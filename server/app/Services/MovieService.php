<?php

namespace App\Services;

use App\Helpers\Language;
use App\Cache\MovieCacheKey;
use App\Clients\TmdbClient;
use App\DTO\Movie\MovieCompanData;
use App\DTO\Movie\MovieListFilterData;
use App\DTO\Movie\MoviePreviewData;
use App\DTO\Movie\MovieSearchData;
use App\DTO\Movie\MovieCheckRecommendationData;
use App\Enums\EventType;
use App\Enums\MovieCompanyRole;
use App\Enums\MovieRecommendation;
use App\Enums\MovieSort;
use App\Enums\MovieType;
use App\Enums\RefreshMovieDataType;
use App\Enums\StorageId;
use App\Exceptions\ApiException;
use App\Helpers\CompanyHelper;
use App\Helpers\MovieHelper;
use App\Jobs\AddImagesToMovie;
use App\Jobs\AddVideosToMovie;
use App\Models\Event;
use App\Models\Movie;
use App\Models\TvSeason;
use App\Models\MovieCompany;
use App\Models\MovieTranslation;
use App\Services\IMDB\ImdbService;
use App\Services\IMDB\ImdbParserService;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;

class MovieService
{
    /**
     * Checking whether the language of the movie is blacklisted.
     *
     * @param string $language
     * @return bool
     */
    public function isBlacklistLanguage(string $language): bool
    {
        return in_array(strtolower($language), ['ru', 'by']);
    }

    /**
     * Search for movies and TV series in TMDB.
     *
     * @param string $title
     * @param int $page
     * @param int|null $year
     * @param array $with
     * @param MovieType|null $type only movies or only TV series, both if null
     * @return Collection<int, MovieSearchData>
     */
    /**
     * Search by a query typed by the user, which can end with the year: "Supernatural 2010".
     * The year is used as a filter; if nothing is found with it, the whole query is searched
     * (the year can be part of the title: "Death Race 2000").
     */
    public function searchTmdbByQuery(string $query, int $page = 1, $with = [], ?MovieType $type = null): Collection
    {
        if (preg_match('/^(.+?)[\s,]+\(?(\d{4})\)?$/u', $query, $m)) {
            $year = (int) $m[2];
            if ($year >= 1888 && $year <= Carbon::now()->year + 1) {
                $movies = $this->searchTmdb(trim($m[1]), $page, $year, $with, $type);
                if ($movies->isNotEmpty() || $page > 1) return $movies;
            }
        }

        return $this->searchTmdb($query, $page, null, $with, $type);
    }

    public function searchTmdb(string $title, int $page = 1, ?int $year = null, $with = [], ?MovieType $type = null): Collection
    {
        $client = app(TmdbClient::class);

        $titles = MovieHelper::getTitles($title);

        // Get info about movies and TV series from the client
        $results = Cache::remember(MovieCacheKey::searchTmdb($title, $page, $year), Carbon::now()->addMinutes(10), function () use ($client, $titles, $page, $year) {
            foreach ($titles as $t) {
                $result = $client->searchMoviesAndTv($t, Language::tmdbLocale(Language::default()), $page, $year);

                $data = [
                    MovieType::MOVIE->value => $result['movie']['results'] ?? [],
                    MovieType::TV->value => $result['tv']['results'] ?? [],
                ];

                if (!empty($data[MovieType::MOVIE->value]) || !empty($data[MovieType::TV->value])) return $data;
            }
            return [];
        });

        $movies = collect();
        foreach (MovieType::cases() as $itemType) {
            if ($type !== null && $type !== $itemType) continue;

            $dateField = $itemType === MovieType::TV ? 'first_air_date' : 'release_date';

            $movies = $movies->merge(collect($results[$itemType->value] ?? [])
                // Filter by language and release date
                ->filter(function ($value) use ($dateField, $itemType, $year) {
                    // Checking if a release date exists
                    if (empty($value[$dateField])) return false;

                    // A TV series must have started by the year (the year can be of any of its seasons)
                    if ($itemType === MovieType::TV && $year !== null && Carbon::parse($value[$dateField])->year > $year) return false;

                    // Language Check
                    if ($this->isBlacklistLanguage($value['original_language'] ?? '')) return false;

                    // Check if the release date has already arrived
                    return !Carbon::parse($value[$dateField])->isFuture();
                })
                ->map(fn($value) => MovieSearchData::fromTmdb($value, $itemType)));
        }

        if ($movies->isEmpty()) return $movies;

        // Sorting: exact title match (and year, if specified), then movies, then TV series
        $variants = $titles->map(fn($t) => mb_strtolower(trim($t)))->all();
        $isExact = fn(MovieSearchData $m) => (in_array(mb_strtolower($m->title), $variants) || in_array(mb_strtolower($m->originalTitle), $variants))
            && ($year === null || ($m->type === MovieType::TV ? $m->releaseYear <= $year : $m->releaseYear === $year));

        $movies = $movies
            ->values()
            ->map(fn(MovieSearchData $m, int $i) => [$m, $isExact($m) ? 0 : 1, $m->type === MovieType::MOVIE ? 0 : 1, $i])
            ->sort(fn($a, $b) => [$a[1], $a[2], $a[3]] <=> [$b[1], $b[2], $b[3]])
            ->map(fn($item) => $item[0])
            ->values();

        $this->fillTvEndYears($movies);

        // A TV series must still have been airing in the year (it started by the year, checked above)
        if ($year !== null) {
            $movies = $movies
                ->reject(fn(MovieSearchData $m) => $m->type === MovieType::TV && $m->endYear !== null && $m->endYear < $year)
                ->values();
        }

        $needsMovieId = in_array('movieId', $with);
        $needsTimecodeId = in_array('timecodeId', $with);

        if (($needsMovieId || $needsTimecodeId)) {
            $user = $needsTimecodeId ? auth('api')->user() : null;

            foreach (MovieType::cases() as $itemType) {
                $items = $movies->where('type', $itemType);
                if ($items->isEmpty()) continue;

                // Searching for movies in the database by TMDB IDs and loading timecodes if necessary.
                // Timecodes of TV series are added per episode, so the user's timecode is given only for movies.
                $withTimecodes = $needsTimecodeId && $user && $itemType === MovieType::MOVIE;

                $dbMovies = Movie::query()
                    ->select(['id', 'slug', 'type', 'tmdb_id'])
                    ->tmdbIds($items->pluck('tmdbId')->all(), $itemType)
                    ->when($withTimecodes, function ($q) use ($user) {
                        $q->with(['timecodes' => fn($q) => $q->select(['id', 'movie_id', 'user_id'])->userId($user->id)]);
                    })
                    ->get()
                    ->keyBy(fn($m) => $m->tmdb_id);

                $items->each(function (MovieSearchData $item) use ($dbMovies, $needsMovieId, $withTimecodes) {
                    $movie = $dbMovies->get($item->tmdbId);
                    if (!$movie) return;

                    if ($needsMovieId) {
                        $item->id = $movie->id;
                        $item->slug = $movie->slug;
                    }

                    if ($withTimecodes && $movie->relationLoaded('timecodes')) {
                        $item->timecodeId = $movie->timecodes->first()?->id;
                    }
                });
            }
        }

        return $movies;
    }

    /**
     * Fills the year of the last episode for TV series from the search (TMDB search does not return it).
     * Imported series take it from the database, the rest from the TMDB details (cached for a day).
     * endYear stays null while the series is still airing.
     *
     * @param Collection<int, MovieSearchData> $movies
     */
    private function fillTvEndYears(Collection $movies): void
    {
        $series = $movies->where('type', MovieType::TV)->keyBy('tmdbId');
        if ($series->isEmpty()) return;

        $endYears = Movie::query()
            ->select(['tmdb_id', 'end_date'])
            ->tmdbIds($series->keys()->all(), MovieType::TV)
            ->get()
            ->mapWithKeys(fn(Movie $m) => [$m->tmdb_id => $m->end_date?->year])
            ->all();

        // Not imported series: from the cache or TMDB
        $missing = $series->keys()->diff(array_keys($endYears))->values();
        if ($missing->isNotEmpty()) {
            $cached = Cache::many($missing->map(fn($id) => MovieCacheKey::tvEndYear($id))->all());

            $toFetch = [];
            foreach ($missing as $id) {
                $value = $cached[MovieCacheKey::tvEndYear($id)] ?? null;
                if (is_array($value)) $endYears[$id] = $value['end_year'];
                else $toFetch[] = $id;
            }

            foreach (app(TmdbClient::class)->tvDetailsMany($toFetch) as $id => $details) {
                if (!$details) continue;

                $endDate = $this->tvEndDate($details);
                $endYears[$id] = $endDate ? Carbon::parse($endDate)->year : null;
                Cache::put(MovieCacheKey::tvEndYear($id), ['end_year' => $endYears[$id]], Carbon::now()->addDay());
            }
        }

        $series->each(function (MovieSearchData $item) use ($endYears) {
            $item->endYear = $endYears[$item->tmdbId] ?? null;
        });
    }

    /**
     * Get the movie from the database by its ID.
     *
     * @param int $id
     *
     * @return Movie|null
     */
    public function getById(int $id): ?Movie
    {
        $cacheKey = MovieCacheKey::id($id);

        // Convert the array back to a model object without querying the database
        if ($movieData = Cache::get($cacheKey)) return Movie::fromCache($movieData);

        $movie = Movie::find($id);
        if ($movie) Cache::put($cacheKey, $movie->toCache(), Carbon::now()->addMinutes(5));

        return $movie;
    }

    /**
     * Get the movie from the database by its slug.
     *
     * @param string $slug
     *
     * @return Movie|null
     */
    public function getBySlug(string $slug): ?Movie
    {
        $cacheKey = MovieCacheKey::slug($slug);

        // Convert the array back to a model object without querying the database
        if ($movieData = Cache::get($cacheKey)) return Movie::fromCache($movieData);

        $movie = Movie::slug($slug)->first();
        if ($movie) Cache::put($cacheKey, $movie->toCache(), Carbon::now()->addMinutes(5));

        return $movie;
    }

    /**
     * Generates a unique slug of the movie page.
     *
     * @param string|null $title
     * @param int|null $year
     *
     * @return string
     */
    public function makeUniqueSlug(?string $title, ?int $year = null): string
    {
        $base = MovieHelper::slugBase($title, $year);

        // For a duplicate, a random suffix of 4 characters is added
        $slug = $base;
        while (Movie::slug($slug)->exists()) $slug = MovieHelper::slugWithSuffix($base);

        return $slug;
    }

    /**
     * Get information about the movie from the database by TMDB ID. If the movie is not in the database, import it.
     *
     * @param int $tmdbId
     * @param string|null $ip
     * @param bool $import
     * @param MovieType $type movie or TV series
     * 
     * @return Movie|null
     */
    public function getOrImport(int $tmdbId, ?string $ip = null, bool $import = true, MovieType $type = MovieType::MOVIE): ?Movie
    {
        $cacheKey = MovieCacheKey::externalTmdbId($tmdbId, $type);

        // Convert the array back to a model object without querying the database
        if ($movieData = Cache::get($cacheKey)) return Movie::fromCache($movieData);

        $movie = Movie::tmdbId($tmdbId, $type)->first();

        if ($movie) {
            Cache::put($cacheKey, $movie->toCache(), Carbon::now()->addMinutes(5));
            return $movie;
        }

        // If the movie is not in the database and the import flag is false, return null
        if (!$import) return null;

        // If an IP address is available, a strict limit is applied to the number of requests to the external API
        if ($ip) {
            $rateKey = 'importFromTmdb:rate:' . $ip;
            $banKey  = 'importFromTmdb:ban:' . $ip;

            // Ban check
            if (RateLimiter::tooManyAttempts($banKey, 1)) {
                throw ApiException::tooManyRequests();
            }

            // Checking the limit of 20 attempts in 60 seconds
            if (RateLimiter::tooManyAttempts($rateKey, 20)) {
                // Activate the ban for 5 minutes
                RateLimiter::hit($banKey, 300);

                // Clearing the attempt counter
                RateLimiter::clear($rateKey);

                throw ApiException::tooManyRequests();
            }

            RateLimiter::hit($rateKey, 60);
        }

        return app()->call([$this, 'importFromTmdb'], ['tmdbId' => $tmdbId, 'type' => $type]);
    }

    /**
     * Get information about the movie from sources and add the movie to the database.
     *
     * @param TmdbClient $tmdbClient
     * @param ImdbService $imdbService
     * @param ImdbParserService $imdbParserService
     * @param CompanyService $companyService
     * @param AznudeService $aznudeService
     * @param GenreService $genreService
     * @param CollectionService $collectionService
     * @param int $tmdbId
     * @param MovieType $type
     * 
     * @return Movie|null
     */
    public function importFromTmdb(
        TmdbClient $tmdbClient,
        ImdbService $imdbService,
        ImdbParserService $imdbParserService,
        CompanyService $companyService,
        AznudeService $aznudeService,
        GenreService $genreService,
        CollectionService $collectionService,
        int $tmdbId,
        MovieType $type = MovieType::MOVIE
    ): ?Movie {
        $isTv = $type === MovieType::TV;

        // TV series data is brought to the form of movie data
        $movieDetails = $tmdbClient->details($type, $tmdbId);
        if ($isTv && $movieDetails) $movieDetails = $this->tvDetailsAsMovie($movieDetails);
        if (empty($movieDetails['release_date'])) throw ApiException::notFound();

        $movieTranslations = $tmdbClient->translations($type, $tmdbId);
        if (!$movieDetails || !$movieTranslations) return null;
        if ($isTv) $movieTranslations = $this->tvTranslationsAsMovie($movieTranslations);

        $infoImdb = !empty($movieDetails['imdb_id']) ? $imdbParserService->info($movieDetails['imdb_id'], $type) : null;

        $aznude = !empty($movieDetails['release_date']) && !empty($movieDetails['title']) ? $aznudeService->search(
            $movieDetails['title'],
            Carbon::parse($movieDetails['release_date'])->year
        ) : null;

        // Get the movie genres, creating the missing ones
        $genres = $genreService->getOrCreateFromTmdb($movieDetails['genres'] ?? []);

        // The series of movies (TV series have none)
        $collectionTmdbId = $movieDetails['belongs_to_collection']['id'] ?? null;
        $collection = $collectionTmdbId ? $collectionService->getOrCreate(
            (int) $collectionTmdbId,
            $movieDetails['belongs_to_collection']['backdrop_path'] ?? null
        ) : null;

        $movie = DB::transaction(function () use ($type, $isTv, $movieDetails, $movieTranslations, $companyService, $infoImdb, $aznude, $genres, $collection) {
            // Saving the movie to the database
            $originalLangCode = strtolower($movieDetails['original_language']);

            $movie = Movie::create([
                'storage_id' => StorageId::TMDB->value,
                'slug' => $this->makeUniqueSlug(
                    $movieDetails['title'] ?? $movieDetails['original_title'] ?? null,
                    Carbon::parse($movieDetails['release_date'])->year
                ),
                'type' => $type,
                'tmdb_id' => $movieDetails['id'],
                'collection_id' => $collection?->id,
                'imdb_id' => $movieDetails['imdb_id'] ?? null,
                'lang_code' => $originalLangCode,
                'duration' => !empty($movieDetails['runtime']) ? $movieDetails['runtime'] * 60 : null,
                'rating_imdb' => $infoImdb->rating ?? null,
                'release_date' => !empty($movieDetails['release_date']) ? $movieDetails['release_date'] : null,
                'end_date' => $isTv ? $this->tvEndDate($movieDetails) : null,
                'seasons_count' => $movieDetails['number_of_seasons'] ?? null,
                'aznude_is_nude' => $aznude?->isNude,
                'aznude_slug' => $aznude?->slug,
            ]);

            if ($isTv) $this->syncTvSeasons($movie->id, $movieDetails['seasons'] ?? []);

            $now = Carbon::now();

            // Overview in the original language (movie details are in English)
            $originalOverview = collect($movieTranslations['translations'])
                ->first(fn($t) => strtolower($t['iso_639_1']) === $originalLangCode && !empty($t['data']['overview']))['data']['overview']
                ?? $movieDetails['overview']
                ?? null;

            // Original-language translation (always inserted, regardless of content languages)
            $originalTranslation = [
                'movie_id' => $movie->id,
                'lang_code' => $originalLangCode,
                'title' => $movieDetails['original_title'],
                'overview' => !empty($originalOverview) ? $originalOverview : null,
                'poster_path' => !empty($movieDetails['poster_path']) ? str_replace('/', '', $movieDetails['poster_path']) : null,
                'backdrop_path' => !empty($movieDetails['backdrop_path']) ? str_replace('/', '', $movieDetails['backdrop_path']) : null,
                'created_at' => $now,
                'updated_at' => $now,
            ];

            // Translation processing
            $insertData = collect($movieTranslations['translations'])
                ->map(fn($t) => [
                    'lang_code' => strtolower($t['iso_639_1']),
                    'title' => $t['data']['title'] ?? null,
                    'overview' => !empty($t['data']['overview']) ? $t['data']['overview'] : null,
                    'poster_path' => null,
                    'backdrop_path' => null,
                ])
                ->filter(fn($t) => array_key_exists($t['lang_code'], Language::content()) && !empty($t['title']))
                ->unique('lang_code')
                ->reject(fn($t) => $t['lang_code'] === $originalLangCode)
                ->map(fn($t) => array_merge($t, [
                    'movie_id' => $movie->id,
                    'created_at' => $now,
                    'updated_at' => $now
                ]))->toArray();

            MovieTranslation::insert(array_merge([$originalTranslation], $insertData));
            $insertData = [];

            // Production processing with TMDB: the names are normalized as for distributors
            $productions = collect($movieDetails['production_companies'] ?? [])
                ->filter(fn(array $comp) => !empty($comp['name']))
                ->map(fn(array $comp) => ['name' => CompanyHelper::normalizeName($comp['name']), 'country' => $comp['origin_country'] ?? null])
                ->unique(fn(array $comp) => mb_strtolower($comp['name']));

            foreach ($productions as $comp) {
                $insertData[] = $companyService->movieCompanyInsert(
                    movie: $movie,
                    company: $companyService->getOrCreateCompany($comp['name'], $comp['country']),
                    role: MovieCompanyRole::PRODUCTION
                );
            }

            $distributors = collect($infoImdb->distributors ?? [])->map(fn(string $name) => ['name' => $name, 'country' => null]);
            foreach ($movieDetails['networks'] ?? [] as $network) {
                if (empty($network['name'])) continue;
                $distributors->push(['name' => CompanyHelper::normalizeName($network['name']), 'country' => $network['origin_country'] ?? null]);
            }

            foreach ($distributors->unique(fn(array $d) => mb_strtolower($d['name'])) as $distributor) {
                $insertData[] = $companyService->movieCompanyInsert(
                    movie: $movie,
                    company: $companyService->getOrCreateCompany($distributor['name'], $distributor['country']),
                    role: MovieCompanyRole::DISTRIBUTOR
                );
            }
            if (!empty($insertData)) MovieCompany::insert($insertData);
            $insertData = [];

            // Linking genres to the movie
            if ($genres->isNotEmpty()) $movie->genres()->attach($genres->pluck('id'));

            return $movie;
        });

        // Get the content rating from IMDB and add it to the movie
        if (isset($movieDetails['imdb_id'])) $imdbService->updateContentRatings(
            parserService: $imdbParserService,
            movie: $movie
        );

        // The other movies of the series are imported in the background, one after another
        if ($collection) $collectionService->scheduleMoviesImport($collection);

        // Asynchronous addition of localized images and videos to a movie
        AddImagesToMovie::dispatch($movie->id, $movieDetails['id'], $type)->delay(Carbon::now()->addSeconds(mt_rand(2, 120)));
        AddVideosToMovie::dispatch($movie->id, $movieDetails['id'], $type)->delay(Carbon::now()->addSeconds(mt_rand(2, 120)));

        // Time lock for updating data if it is missing
        foreach (
            [
                RefreshMovieDataType::IMDB_INFO,
                RefreshMovieDataType::IMDB_CONTENT_RATINGS
            ] as $t
        ) {
            Cache::put(MovieCacheKey::refreshData($movie->id, $t), true, Carbon::now()->addMinutes(20));
        }

        return $movie;
    }

    /**
     * Data of the movie card (lists, series). The movie needs the loaded translations and the original translation.
     *
     * @param Movie $movie
     * @param string $langCode
     * @return MovieSearchData
     */
    public function toCardData(Movie $movie, string $langCode): MovieSearchData
    {
        $translation = $movie->translations->firstWhere('lang_code', $langCode)
            ?? $movie->translations->firstWhere('lang_code', Language::fallback());
        $original = $movie->originalTranslation;

        $posterPath = $translation?->poster_path ?? $original?->poster_path;

        return new MovieSearchData(
            id: $movie->id,
            tmdbId: $movie->tmdb_id,
            slug: $movie->slug,
            type: $movie->type,
            endYear: $movie->end_date?->year,
            ratingImdb: $movie->rating_imdb,
            releaseYear: $movie->release_date->year,
            title: $translation?->title ?? $original?->title,
            originalTitle: $original?->title,
            posterUrl: $posterPath ? TmdbClient::getImageUrl('w200', str_replace('/', '', $posterPath)) : null,
            trailer: $translation?->trailer ?? $original?->trailer,
        );
    }

    /**
     * Get all translations of the movie (content languages and the original language).
     * There are only a few of them, so they are loaded with one query and cached together.
     *
     * @param Movie $movie
     *
     * @return Collection<int, MovieTranslation>
     */
    private function getTranslations(Movie $movie): Collection
    {
        $data = Cache::remember(MovieCacheKey::translations($movie->id), Carbon::now()->addMinutes(5), function () use ($movie) {
            return $movie->translations()
                ->get()
                ->map(fn($t) => $t->getRawOriginal())
                ->toArray();
        });

        return MovieTranslation::hydrate($data);
    }

    /**
     * Get a translation for a movie.
     * 
     * @param Movie $movie
     * @param string $langCode
     * 
     * @return MovieTranslation|null
     */
    public function getTranslation(Movie $movie, ?string $langCode = null): ?MovieTranslation
    {
        $langCode ??= Language::default();

        $translations = $this->getTranslations($movie);

        // First, select your preferred language. if it is not available, select English.
        return $translations->firstWhere('lang_code', $langCode)
            ?? $translations->firstWhere('lang_code', Language::fallback());
    }

    /**
     * Get the movie translation in its original language (movies.lang_code).
     *
     * @param Movie $movie
     *
     * @return MovieTranslation|null
     */
    public function getOriginalTranslation(Movie $movie): ?MovieTranslation
    {
        return $this->getTranslations($movie)->firstWhere('lang_code', $movie->lang_code);
    }

    /**
     * Gives info about the movie if timecodes exist for the specified movie.
     * 
     * @param string $title
     * @param int|null $year
     * @param string $langCode
     * @return MoviePreviewData|null
     */
    public function searchTimecodes(string $title, ?int $year = null, ?string $langCode = null, ?MovieType $type = null): ?MoviePreviewData
    {
        $langCode ??= Language::default();

        $movie = Cache::remember(MovieCacheKey::preview($title, $year, $type), Carbon::now()->addMinutes(5), function () use ($title, $year, $type) {
            $movie = Movie::findByTitlesYear(MovieHelper::getTitles($title)->all(), $year)
                ->when($type, fn($q) => $q->where('type', $type->value))
                ->whereHas('timecodes', function ($q) {
                    $q->whereHas('user', fn($u) => $u->whereNull('deleted_at'));
                })
                ->first();
            return $movie ? $movie->toCache() : null;
        });

        if (!$movie) return null;

        $movie = Movie::fromCache($movie);

        $translation = $this->getTranslation($movie, $langCode);

        if (!$translation) return null;

        $originalTranslation = $this->getOriginalTranslation($movie);

        return new MoviePreviewData(
            id: $movie->id,
            type: $movie->type,
            releaseYear: $movie->release_date?->year,
            endYear: $movie->end_date?->year,
            title: $translation->title ?? $originalTranslation?->title,
            originalTitle: $originalTranslation?->title,
            posterPath: $translation->poster_path ?? $originalTranslation?->poster_path,
        );
    }

    /**
     * Returns text with a recommendation to watch the movie.
     * 
     * @param Movie $movie
     * @param Collection $productions
     * @param Collection $distributors
     * @param string $langCode
     * @return MovieCheckRecommendationData
     */
    public function checkRecommendation(
        Movie $movie,
        Collection $productions,
        Collection $distributors,
        int $sanctionCount,
        ?string $langCode = null
    ): MovieCheckRecommendationData {
        $langCode ??= Language::default();

        // Checking the age of a movie
        $isNew = MovieHelper::isNew($movie->newnessDate());

        // Productions hazard
        if ($productions->isEmpty()) return MovieCheckRecommendationData::fromLang(
            color: 'red',
            key: $isNew ? 'NoProductionYear' : 'NoProduction',
            langCode: $langCode,
            isTv: $movie->isTv()
        );

        $prodHazardHigh = $productions->contains('hazardLevel', MovieCompanData::HAZARD_HIGH);
        if ($prodHazardHigh) return MovieCheckRecommendationData::fromLang(
            color: 'red',
            key: $isNew ? 'ProductionYear' : 'Production',
            langCode: $langCode,
            isTv: $movie->isTv()
        );

        // Checking for sanctions (bans and strikes)
        if ($sanctionCount > 0) return MovieCheckRecommendationData::fromLang(
            color: 'red',
            key: 'Sanction',
            langCode: $langCode,
            isTv: $movie->isTv()
        );

        // Distributors hazard
        if ($distributors->isEmpty()) return MovieCheckRecommendationData::fromLang(
            color: $isNew ? 'red' : 'yellow',
            key: $isNew ? 'NoDistributorYear' : 'NoDistributor',
            langCode: $langCode,
            isTv: $movie->isTv()
        );

        $distHazard = $distributors->max('hazardLevel') ?? 0;
        if ($distHazard > 0) return MovieCheckRecommendationData::fromLang(
            color: $isNew ? 'red' : 'yellow',
            key: $isNew ? 'DistributorYear' : 'Distributor',
            langCode: $langCode,
            isTv: $movie->isTv()
        );

        // Productions with moderate hazard (together with a new movie it is red)
        $prodHazardModerate = $productions->contains('hazardLevel', MovieCompanData::HAZARD_MODERATE);
        if ($prodHazardModerate) return MovieCheckRecommendationData::fromLang(
            color: $isNew ? 'red' : 'yellow',
            key: $isNew ? 'ProductionModerateYear' : 'ProductionModerate',
            langCode: $langCode,
            isTv: $movie->isTv()
        );

        // Year
        if ($isNew) return MovieCheckRecommendationData::fromLang(
            color: 'yellow',
            key: 'Year',
            langCode: $langCode,
            isTv: $movie->isTv()
        );

        return MovieCheckRecommendationData::fromLang(
            color: 'green',
            key: 'Safe',
            langCode: $langCode,
            isTv: $movie->isTv()
        );
    }

    /**
     * Types of movie data that are missing or outdated and need to be refreshed.
     *
     * @param Movie $movie
     * @param Collection $contentRatings
     * @param Collection $distributors
     * @return RefreshMovieDataType[]
     */
    public function refreshTypes(Movie $movie, Collection $contentRatings, Collection $distributors): array
    {
        $types = [];
        if ($contentRatings->isEmpty()) $types[] = RefreshMovieDataType::IMDB_CONTENT_RATINGS;
        if ($distributors->isEmpty() || !$movie->rating_imdb) $types[] = RefreshMovieDataType::IMDB_INFO;

        if ($movie->aznude_slug === null) $types[] = RefreshMovieDataType::AZNUDE;

        // New episodes of a TV series that is still in production
        if ($movie->isAiring() && $movie->updated_at?->lt(Carbon::now()->subDays(3))) {
            $types[] = RefreshMovieDataType::TMDB_TV_STATUS;
        }

        return $types;
    }

    /**
     * Brings the TMDB details of a TV series to the form of movie details.
     *
     * @param array $details
     * @return array
     */
    private function tvDetailsAsMovie(array $details): array
    {
        return array_merge($details, [
            'title' => $details['name'] ?? null,
            'original_title' => $details['original_name'] ?? null,
            'release_date' => $details['first_air_date'] ?? null,
            // Duration of an episode
            'runtime' => $details['episode_run_time'][0] ?? $details['last_episode_to_air']['runtime'] ?? null,
            'imdb_id' => $details['external_ids']['imdb_id'] ?? null,
        ]);
    }

    /**
     * Brings the TMDB translations of a TV series to the form of movie translations (data.name -> data.title).
     *
     * @param array $translations
     * @return array
     */
    private function tvTranslationsAsMovie(array $translations): array
    {
        $translations['translations'] = collect($translations['translations'] ?? [])
            ->map(function ($t) {
                $t['data']['title'] = $t['data']['name'] ?? null;
                return $t;
            })
            ->all();

        return $translations;
    }

    /**
     * The date of the last episode of a finished TV series, null while it is still airing.
     *
     * @param array $details TMDB details of the TV series
     * @return string|null
     */
    private function tvEndDate(array $details): ?string
    {
        if ($details['in_production'] ?? true) return null;

        return !empty($details['last_air_date']) ? $details['last_air_date'] : null;
    }

    /**
     * Saves the seasons of a TV series from TMDB details: only the seasons that have already started
     * (the rest appear on the next refresh), the seasons that are no longer in TMDB are deleted.
     *
     * @param int $movieId
     * @param array $tmdbSeasons 'seasons' from TMDB TV series details
     */
    public function syncTvSeasons(int $movieId, array $tmdbSeasons): void
    {
        $rows = collect($tmdbSeasons)
            // Season 0 is specials on TMDB: they are not supported
            ->filter(fn($s) => ($s['season_number'] ?? 0) > 0
                && ($s['episode_count'] ?? 0) > 0
                && !empty($s['air_date'])
                && !Carbon::parse($s['air_date'])->isFuture())
            ->map(fn($s) => [
                'movie_id' => $movieId,
                'season' => (int) $s['season_number'],
                'episode_count' => (int) $s['episode_count'],
                'release_date' => $s['air_date'],
            ])
            ->unique('season')
            ->values();

        DB::transaction(function () use ($movieId, $rows) {
            TvSeason::where('movie_id', $movieId)->whereNotIn('season', $rows->pluck('season')->all())->delete();
            if ($rows->isNotEmpty()) {
                TvSeason::upsert($rows->all(), ['movie_id', 'season'], ['episode_count', 'release_date']);
            }
        });
    }

    /**
     * Updates the data of a TV series that changes over time: the end of the series, number of seasons.
     *
     * @param Movie $movie
     */
    public function refreshTvStatus(Movie $movie): void
    {
        if (!$movie->isTv() || !$movie->tmdb_id) return;

        $details = app(TmdbClient::class)->details(MovieType::TV, $movie->tmdb_id);
        if (!$details) return;

        DB::transaction(function () use ($movie, $details) {
            Movie::whereKey($movie->id)->update([
                'end_date' => $this->tvEndDate($details),
                'seasons_count' => $details['number_of_seasons'] ?? null,
                'updated_at' => Carbon::now(),
            ]);

            $this->syncTvSeasons($movie->id, $details['seasons'] ?? []);
        });

        Cache::forget(MovieCacheKey::id($movie->id));
        Cache::forget(MovieCacheKey::slug($movie->slug));
        Cache::forget(MovieCacheKey::externalTmdbId($movie->tmdb_id, MovieType::TV));
    }

    /**
     * Get the latest movies that have been checked.
     *
     * @param string $langCode
     * @param int $limit
     * @return Collection
     */
    public function latestChecked(int $limit = 20, ?string $langCode = null): Collection
    {
        $langCode ??= Language::default();

        $data = Cache::remember(MovieCacheKey::latestChecked($langCode), Carbon::now()->addMinutes(5), function () use ($langCode, $limit) {
            $events = Event::query()
                ->type(EventType::CHECK_MOVIE)
                ->with([
                    'movie.translations' => function ($q) use ($langCode) {
                        $q->whereIn('lang_code', Language::withFallback($langCode));
                    },
                    'movie.originalTranslation',
                ])
                ->orderByDesc('created_at')
                ->limit($limit + 2)
                ->get();

            return $events
                ->map(fn($event) => $event->movie)
                ->filter()
                ->unique('id')
                ->take($limit)
                ->map(function (Movie $movie) use ($langCode) {
                    $translation = $movie->translations->firstWhere('lang_code', $langCode)
                        ?? $movie->translations->firstWhere('lang_code', Language::fallback());
                    $original = $movie->originalTranslation;

                    $posterPath = $translation?->poster_path ?? $original?->poster_path;

                    return (new MovieSearchData(
                        id: $movie->id,
                        tmdbId: $movie->tmdb_id,
                        slug: $movie->slug,
                        type: $movie->type,
                        endYear: $movie->end_date?->year,
                        ratingImdb: $movie->rating_imdb,
                        releaseYear: $movie->release_date?->year,
                        title: $translation?->title ?? $original?->title,
                        originalTitle: $original?->title,
                        posterUrl: $posterPath ? TmdbClient::getImageUrl('w200', str_replace('/', '', $posterPath)) : null,
                        trailer: $translation?->trailer ?? $original?->trailer,
                    ))->toArray();
                })
                ->values()
                ->toArray();
        });

        return collect($data)->map(fn(array $item) => MovieSearchData::fromArray($item));
    }

    /**
     * Get a list of movies with added timecodes
     *
     * @param int $page
     * @param int $limit
     * @param string $langCode
     * @param MovieListFilterData|null $filters
     * @return array
     */
    public function latestWithTimecodes(int $page = 1, int $limit = 20, ?string $langCode = null, ?MovieListFilterData $filters = null): array
    {
        $langCode ??= Language::default();

        $filters ??= new MovieListFilterData();

        $data = Cache::remember(MovieCacheKey::latestWithTimecodes($page, $limit, $langCode, $filters->cacheKey()), Carbon::now()->addMinutes(2), function () use ($langCode, $page, $limit, $filters) {
            $query = Movie::query()
                ->whereHas('timecodes')
                ->withMax('timecodes as latest_timecode_at', 'created_at');

            $this->applyListFilters($query, $filters);

            match ($filters->sort) {
                MovieSort::ADDED => $query->orderByDesc('latest_timecode_at'),
                MovieSort::RELEASE_DESC => $query->orderByDesc('release_date')->orderByDesc('latest_timecode_at'),
                MovieSort::RELEASE_ASC => $query->orderBy('release_date')->orderByDesc('latest_timecode_at'),
            };

            $paginator = $query
                ->orderByDesc('id')
                ->with([
                    'translations' => fn($q) => $q->whereIn('lang_code', Language::withFallback($langCode)),
                    'originalTranslation',
                ])
                ->paginate($limit, ['*'], 'page', $page);

            return [
                'total' => $paginator->total(),
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'items' => $paginator->getCollection()
                    ->map(fn(Movie $movie) => $this->toCardData($movie, $langCode)->toArray())
                    ->all()
            ];
        });

        return [
            'total' => $data['total'],
            'current_page' => $data['current_page'],
            'last_page' => $data['last_page'],
            'items' => collect($data['items'])->map(fn(array $item) => MovieSearchData::fromArray($item))
        ];
    }

    /**
     * Apply the list filters to the movie query.
     */
    private function applyListFilters(Builder $query, MovieListFilterData $filters): void
    {
        if ($filters->type !== null) $query->where('type', $filters->type->value);

        // The movie must have all the genres
        foreach ($filters->genres as $genre) {
            $query->whereHas('genres', fn($q) => $q->where('slug', $genre));
        }

        if ($filters->yearFrom !== null) $query->where('release_date', '>=', Carbon::create($filters->yearFrom)->startOfYear());
        if ($filters->yearTo !== null) $query->where('release_date', '<=', Carbon::create($filters->yearTo)->endOfYear());
        if ($filters->rating !== null) $query->where('rating_imdb', '>=', $filters->rating);

        // The movie must have one of the recommendations
        if (!empty($filters->recommendations)) {
            $query->where(function (Builder $q) use ($filters) {
                foreach ($filters->recommendations as $recommendation) {
                    $q->orWhere(fn(Builder $q) => $this->whereRecommendation($q, $recommendation));
                }
            });
        }
    }

    /**
     * SQL version of checkRecommendation(), the conditions must match it.
     */
    private function whereRecommendation(Builder $query, MovieRecommendation $recommendation): void
    {
        $newSince = MovieHelper::newSince();

        // For TV series, the date of the last episode
        $newnessDate = DB::raw("CASE WHEN movies.type = 'tv' AND movies.end_date IS NULL THEN CURRENT_DATE ELSE COALESCE(movies.end_date, movies.release_date) END");

        $production = fn(Builder $q) => $q->where('role_id', MovieCompanyRole::PRODUCTION->value);
        $highHazardProduction = fn(Builder $q) => $this->whereHazardCompany($production($q), MovieCompanData::HAZARD_HIGH);
        $moderateHazardProduction = fn(Builder $q) => $this->whereHazardCompany($production($q), MovieCompanData::HAZARD_MODERATE);
        $distributor = fn(Builder $q) => $q->where('role_id', MovieCompanyRole::DISTRIBUTOR->value);
        $hazardDistributor = fn(Builder $q) => $this->whereHazardCompany($distributor($q));
        $sanction = fn(Builder $q) => $this->whereBlockingSanction($q);

        // Productions are known and without high hazard, no bans/strikes
        $baseSafe = fn(Builder $q) => $q
            ->whereHas('companies', $production)
            ->whereDoesntHave('companies', $highHazardProduction)
            ->whereDoesntHave('sanctions', $sanction);

        $distributorSafe = fn(Builder $q) => $q
            ->whereHas('companies', $distributor)
            ->whereDoesntHave('companies', $hazardDistributor);

        $distributorUnsafe = fn(Builder $q) => $q->where(fn(Builder $q) => $q
            ->whereDoesntHave('companies', $distributor)
            ->orWhereHas('companies', $hazardDistributor));

        match ($recommendation) {
            MovieRecommendation::GREEN => $baseSafe($query)
                ->where($newnessDate, '<=', $newSince)
                ->whereDoesntHave('companies', $moderateHazardProduction)
                ->where(fn(Builder $q) => $distributorSafe($q)),

            // Old with unsafe distributors, or safe distributors and (new or old with moderate hazard production)
            MovieRecommendation::YELLOW => $baseSafe($query)->where(fn(Builder $q) => $q
                ->where(fn(Builder $q) => $distributorUnsafe($q->where($newnessDate, '<=', $newSince)))
                ->orWhere(fn(Builder $q) => $distributorSafe($q)->where(fn(Builder $q) => $q
                    ->where(fn(Builder $q) => $q
                        ->where($newnessDate, '>', $newSince)
                        ->whereDoesntHave('companies', $moderateHazardProduction))
                    ->orWhere(fn(Builder $q) => $q
                        ->where($newnessDate, '<=', $newSince)
                        ->whereHas('companies', $moderateHazardProduction))))),

            MovieRecommendation::RED => $query->where(fn(Builder $q) => $q
                ->whereDoesntHave('companies', $production)
                ->orWhereHas('companies', $highHazardProduction)
                ->orWhereHas('sanctions', $sanction)
                ->orWhere(fn(Builder $q) => $distributorUnsafe($q->where($newnessDate, '>', $newSince)))
                ->orWhere(fn(Builder $q) => $q
                    ->where($newnessDate, '>', $newSince)
                    ->whereHas('companies', $moderateHazardProduction))),
        };
    }

    /**
     * Movie companies with the hazard level (any hazard if null),
     * the same as MovieCompanData::getHazardLevel().
     */
    private function whereHazardCompany(Builder $query, ?int $level = null): Builder
    {
        $matchAny = fn(Builder $q, array $keywords) => $q->where(function (Builder $q) use ($keywords) {
            foreach ($keywords as $keyword) {
                $q->orWhereRaw('LOWER(name) LIKE ?', ['%' . $keyword . '%']);
            }
        });

        return $query->whereHas('company', function (Builder $q) use ($level, $matchAny) {
            if ($level === null) {
                $matchAny($q, MovieCompanData::hazardKeywords());
                return;
            }

            // Keywords of the level, but not of the levels checked before it
            $before = [];
            $keywordsByLevel = MovieCompanData::hazardKeywordsByLevel();
            foreach ($keywordsByLevel as $itemLevel => $keywords) {
                if ($itemLevel === $level) break;
                $before = array_merge($before, $keywords);
            }

            $matchAny($q, $keywordsByLevel[$level] ?? []);
            if (!empty($before)) $q->whereNot(fn(Builder $q) => $matchAny($q, $before));
        });
    }

    /**
     * Approved sanctions (the same as MovieSanctionService::getCount()).
     */
    private function whereBlockingSanction(Builder $query): Builder
    {
        return $query->whereNotNull('approved_at');
    }
}
