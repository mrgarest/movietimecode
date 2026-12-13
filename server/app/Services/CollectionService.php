<?php

namespace App\Services;

use App\Cache\MovieCacheKey;
use App\Clients\TmdbClient;
use App\DTO\Movie\MovieSearchData;
use App\Enums\MovieType;
use App\Helpers\Language;
use App\Jobs\ImportCollectionMovies;
use App\Jobs\ImportMovieFromTmdb;
use App\Models\Movie;
use App\Models\MovieCollection;
use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use RuntimeException;

class CollectionService
{
    /**
     * Interval between the imports of the movies of one series, in seconds: 2 minutes plus a random 0–60 seconds.
     */
    private const IMPORT_INTERVAL = 120;
    private const IMPORT_INTERVAL_JITTER = 60;

    /**
     * A series is checked for new movies again not earlier than in this count of days, and only when someone opens one of its movies.
     */
    private const RECHECK_AFTER_DAYS = 30;

    public function __construct(
        protected TmdbClient $tmdbClient,
        protected MovieService $movieService
    ) {}

    /**
     * Get the collection by TMDB ID, creating it if it is missing.
     *
     * @param int $tmdbId ID of the collection in TMDB
     * @param string|null $backdropPath background of the collection from TMDB
     * @return MovieCollection
     */
    public function getOrCreate(int $tmdbId, ?string $backdropPath = null): MovieCollection
    {
        $backdropPath = !empty($backdropPath) ? str_replace('/', '', $backdropPath) : null;

        $collection = MovieCollection::firstOrCreate(['tmdb_id' => $tmdbId], ['backdrop_path' => $backdropPath]);

        // The collection was created without a background (by an older version)
        if ($collection->backdrop_path === null && $backdropPath !== null) {
            $collection->update(['backdrop_path' => $backdropPath]);
        }

        return $collection;
    }

    /**
     * The collection of the movie that someone opened, the series is checked for new movies if it is time.
     *
     * @param Movie $movie
     * @return MovieCollection|null
     */
    public function checkForMovie(Movie $movie): ?MovieCollection
    {
        $collection = $movie->collection_id ? MovieCollection::find($movie->collection_id) : null;
        if ($collection) $this->scheduleMoviesImport($collection);

        return $collection;
    }

    /**
     * Whether it is time to check the series for the movies that are not in the database: never checked, or checked more than RECHECK_AFTER_DAYS days ago.
     *
     * @param MovieCollection $collection
     * @return bool
     */
    public function needsMoviesImport(MovieCollection $collection): bool
    {
        return $collection->checked_at === null
            || $collection->checked_at->lt(Carbon::now()->subDays(self::RECHECK_AFTER_DAYS));
    }

    /**
     * Schedules the check of the series for the movies that are not in the database, if it is time.
     *
     * @param MovieCollection $collection
     */
    public function scheduleMoviesImport(MovieCollection $collection): void
    {
        if (!$this->needsMoviesImport($collection)) return;

        // Page views and imports of the same series do not schedule it twice
        if (!Cache::add(MovieCacheKey::collectionImportScheduled($collection->id), true, Carbon::now()->addHours(2))) return;

        ImportCollectionMovies::dispatch($collection->id);
    }

    /**
     * Queues the import of the movies of the series that are not in the database yet, one after another with an interval, so that they are not parsed all at once.
     *
     * @param MovieCollection $collection
     * @throws RuntimeException if TMDB did not answer (the job is retried)
     */
    public function importMovies(MovieCollection $collection): void
    {
        $details = $this->tmdbClient->collectionDetails($collection->tmdb_id);
        if ($details === null) throw new RuntimeException("TMDB did not answer for the collection {$collection->tmdb_id}");

        $parts = collect($details['parts'] ?? [])->filter(fn(array $part) => !empty($part['id']));

        $existing = Movie::tmdbIds($parts->pluck('id')->all(), MovieType::MOVIE)->pluck('tmdb_id')->all();

        // Movies of the series that are already in the database but were added to the collection in TMDB later
        Movie::tmdbIds($existing, MovieType::MOVIE)
            ->whereNull('collection_id')
            ->toBase()
            ->update(['collection_id' => $collection->id]);

        // Only movies that are already released: unreleased ones are picked up by a later check
        $today = Carbon::today()->toDateString();
        $toImport = $parts
            ->filter(fn(array $part) => !empty($part['release_date']) && $part['release_date'] <= $today)
            ->reject(fn(array $part) => in_array($part['id'], $existing))
            ->sortBy('release_date');

        $delay = 0;
        foreach ($toImport as $part) {
            $delay += self::IMPORT_INTERVAL + mt_rand(0, self::IMPORT_INTERVAL_JITTER);
            ImportMovieFromTmdb::dispatch((int) $part['id'])->delay(Carbon::now()->addSeconds($delay));
        }

        $collection->update([
            'checked_at' => Carbon::now(),
            'backdrop_path' => $collection->backdrop_path
                ?? (!empty($details['backdrop_path']) ? str_replace('/', '', $details['backdrop_path']) : null),
        ]);
    }

    /**
     * Movies of the series that are in the database, in the order of release.
     *
     * @param MovieCollection $collection
     * @param string|null $langCode
     * @return Collection<int, MovieSearchData>
     */
    public function getMovies(MovieCollection $collection, ?string $langCode = null): Collection
    {
        $langCode ??= Language::default();

        $items = Cache::remember(MovieCacheKey::collectionMovies($collection->id, $langCode), Carbon::now()->addMinutes(5), function () use ($collection, $langCode) {
            return $collection->movies()
                ->orderBy('release_date')
                ->orderBy('id')
                ->with([
                    'translations' => fn($q) => $q->whereIn('lang_code', Language::withFallback($langCode)),
                    'originalTranslation',
                ])
                ->get()
                ->map(fn(Movie $movie) => $this->movieService->toCardData($movie, $langCode)->toArray())
                ->all();
        });

        return collect($items)->map(fn(array $item) => MovieSearchData::fromArray($item));
    }
}
