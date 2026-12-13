<?php

namespace App\Http\Controllers\Api;

use App\Enums\MovieCompanyRole;
use App\Enums\MovieSort;
use App\Enums\MovieType;
use App\DTO\Movie\MovieListFilterData;
use App\Exceptions\ApiException;
use App\Helpers\RequestManager;
use App\Http\Controllers\Controller;
use App\Http\Resources\Movie\MovieCardResource;
use App\Http\Resources\Movie\MovieCheckResource;
use App\Http\Resources\Movie\MovieDetailResource;
use App\Http\Resources\Movie\MoviePreviewResource;
use App\Http\Resources\Movie\MovieSearchResource;
use App\Http\Resources\SuccessResource;
use App\Models\Movie;
use App\Services\CollectionService;
use App\Services\CompanyService;
use App\Services\IMDB\ImdbService;
use App\Services\MovieSanctionService;
use App\Services\MovieService;
use App\Services\RefreshMovieDataService;
use App\Services\TimecodeService;
use App\Services\TvSeasonService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rules\Enum;
use Illuminate\Support\Facades\Validator;

class MovieController extends Controller
{
    public function __construct(
        protected MovieService $movieService
    ) {}

    /**
     * Search for movies and TV series by title ("type" = movie | tv to search only one of them).
     */
    public function search(Request $request)
    {
        $type = $request->validate(['type' => ['nullable', new Enum(MovieType::class)]])['type'] ?? null;

        return $this->searchResponse($request, ['movieId'], $type ? MovieType::from($type) : null);
    }

    /**
     * Search for movies by title.
     * Only movies: old versions of the extension do not know about TV series.
     * @deprecated used by old versions of the extension (API v2)
     */
    public function searchLegacy(Request $request)
    {
        return $this->searchResponse($request, type: MovieType::MOVIE);
    }

    private function searchResponse(Request $request, array $alwaysWith = [], ?MovieType $type = null): SuccessResource
    {
        $validated = $request->validate([
            'q' => 'required|string',
            'page' => 'nullable|integer',
            'year' => 'nullable|integer',
            'with' => 'nullable|string',
        ]);

        $with = $request->filled('with') ? explode(',', $validated['with']) : [];
        $with = array_values(array_unique(array_merge($with, $alwaysWith)));
        MovieSearchResource::setWith($with);

        $query = trim(urldecode($validated['q']));
        $page = $validated['page'] ?? 1;

        // Without the year parameter the year can be typed in the query itself ("Supernatural 2010")
        $items = isset($validated['year'])
            ? $this->movieService->searchTmdb(title: $query, page: $page, year: $validated['year'], with: $with, type: $type)
            : $this->movieService->searchTmdbByQuery(query: $query, page: $page, with: $with, type: $type);

        return new SuccessResource([
            'items' => MovieSearchResource::collection($items)
        ]);
    }

    /**
     * Gives info about the movie if timecodes exist for the specified movie (only movies).
     * @deprecated used by old versions of the extension (API v2)
     */
    public function searchTimecodesLegacy(Request $request)
    {
        return $this->searchTimecodesResponse($request, MovieType::MOVIE);
    }

    /**
     * Gives info about the movie or TV series if timecodes exist for it.
     */
    public function searchTimecodes(Request $request)
    {
        return $this->searchTimecodesResponse($request);
    }

    private function searchTimecodesResponse(Request $request, ?MovieType $type = null): MoviePreviewResource
    {
        $validated = $request->validate([
            'q' => 'required|string',
            'year' => 'nullable|integer'
        ]);

        $data = $this->movieService->searchTimecodes(
            title: trim(urldecode($validated['q'])),
            year: $validated['year'] ?? null,
            type: $type
        );

        if (!$data) throw ApiException::notFound();

        return new MoviePreviewResource($data);
    }

    /**
     * Movie import by TMDB ID: the entry point for movies from the TMDB search.
     */
    public function import(
        Request $request,
        int $tmdbId,
        MovieService $movieService,
    ) {
        $type = $request->validate(['type' => ['nullable', new Enum(MovieType::class)]])['type'] ?? null;

        // Get the movie model
        $movie = $movieService->getOrImport(
            tmdbId: $tmdbId,
            ip: RequestManager::getIp($request),
            type: $type ? MovieType::from($type) : MovieType::MOVIE
        );

        if (!$movie) throw ApiException::notFound();

        return new SuccessResource([
            'id' => $movie->id,
            'slug' => $movie->slug,
            'type' => $movie->type->value,
            'tmdb_id' => $movie->tmdb_id
        ]);
    }

    /**
     * Movie check.
     */
    public function check(int $movieId, MovieService $movieService)
    {
        $movie = $movieService->getById($movieId);
        if (!$movie) throw ApiException::notFound();

        return app()->call([$this, 'checkResource'], ['movie' => $movie]);
    }

    /**
     * Seasons of a TV series.
     */
    public function seasons(int $movieId, MovieService $movieService, TvSeasonService $tvSeasonService)
    {
        $movie = $movieService->getById($movieId);
        if (!$movie || !$movie->isTv() || !$movie->tmdb_id) throw ApiException::notFound();

        $seasons = $tvSeasonService->seasons($movie);
        if ($seasons === null) throw ApiException::clientResponseNotReceived();

        return new SuccessResource([
            'seasons' => $seasons->map->toArray()->all(),
        ]);
    }

    /**
     * Movie check by TMDB ID (with import).
     * @deprecated used by old versions of the extension (API v2)
     */
    public function checkByTmdb(Request $request, int $tmdbId, MovieService $movieService)
    {
        $movie = $movieService->getOrImport(
            tmdbId: $tmdbId,
            ip: RequestManager::getIp($request)
        );
        if (!$movie) throw ApiException::notFound();

        return app()->call([$this, 'checkResource'], ['movie' => $movie]);
    }

    /**
     * Collects the movie check data.
     */
    public function checkResource(
        Movie $movie,
        MovieService $movieService,
        MovieSanctionService $sanctionService,
        TimecodeService $timecodeService,
        CompanyService $companyService,
        ImdbService $imdbService,
        CollectionService $collectionService
    ): MovieCheckResource {
        // The series of the movie is checked for new movies in the background
        $collectionService->checkForMovie($movie);

        // Get the count of sanctions
        $sanctionCount = $sanctionService->getCount($movie->id);
        $collectionSanctioned = $sanctionService->hasCollectionSanctions($movie);

        // Maximum count of added segments
        $segmentsCount = $timecodeService->getMaxSegmentsCount($movie->id);

        // Get companies for the movie
        $companies = $companyService->getForMovie($movie);
        $productions = $companies->where('role', MovieCompanyRole::PRODUCTION)->values();
        $distributors = $companies->where('role', MovieCompanyRole::DISTRIBUTOR)->values();

        // Get content ratings
        $contentRatings = $imdbService->getContentRatings($movie);

        // Recommendation for the movie
        $recommendation = $movieService->checkRecommendation(
            movie: $movie,
            productions: $productions,
            distributors: $distributors,
            sanctionCount: $sanctionCount,
            collectionSanctioned: $collectionSanctioned
        );

        // Starts updating data if it is missing or outdated
        RefreshMovieDataService::dispatch($movie->id, $movieService->refreshTypes($movie, $contentRatings, $distributors));

        return new MovieCheckResource([
            'movie' => $movie,
            'productions' => $productions,
            'distributors' => $distributors,
            'sanctionCount' => $sanctionCount,
            'collectionSanctioned' => $collectionSanctioned,
            'segmentsCount' => $segmentsCount,
            'contentRatings' => $contentRatings,
            'recommendation' => $recommendation
        ]);
    }

    /**
     * Movie Details.
     * @deprecated
     */
    public function details(
        Request $request,
        int $tmdbId,
        MovieService $movieService,
        MovieSanctionService $sanctionService,
        CompanyService $companyService,
        ImdbService $imdbService,
        CollectionService $collectionService
    ) {
        // Get the movie model
        $movie = $movieService->getOrImport(
            tmdbId: $tmdbId,
            ip: RequestManager::getIp($request)
        );

        if (!$movie) throw ApiException::notFound();

        // The series of the movie is checked for new movies in the background
        $collectionService->checkForMovie($movie);

        $translation = $movieService->getTranslation($movie);
        $originalTranslation = $movieService->getOriginalTranslation($movie);

        // Get the count of sanctions
        $sanctionCount = $sanctionService->getCount($movie->id);
        $collectionSanctioned = $sanctionService->hasCollectionSanctions($movie);

        // Get companies for the movie
        $companies = $companyService->getForMovie($movie);
        $productions = $companies->where('role', MovieCompanyRole::PRODUCTION)->values();
        $distributors = $companies->where('role', MovieCompanyRole::DISTRIBUTOR)->values();

        // Get content ratings
        $contentRatings = $imdbService->getContentRatings($movie);

        // Recommendation for the movie
        $recommendation = $movieService->checkRecommendation(
            movie: $movie,
            productions: $productions,
            distributors: $distributors,
            sanctionCount: $sanctionCount,
            collectionSanctioned: $collectionSanctioned
        );

        // Starts updating data if it is missing or outdated
        RefreshMovieDataService::dispatch($movie->id, $movieService->refreshTypes($movie, $contentRatings, $distributors));

        return new MovieDetailResource([
            'movie' => $movie,
            'translation' => $translation,
            'originalTranslation' => $originalTranslation,
            'productions' => $productions,
            'distributors' => $distributors,
            'sanctionCount' => $sanctionCount,
            'collectionSanctioned' => $collectionSanctioned,
            'contentRatings' => $contentRatings,
            'recommendation' => $recommendation
        ]);
    }

    /**
     * List of movies with timecodes.
     */
    public function withTimecodes(Request $request, MovieService $movieService)
    {
        $yearRule = 'nullable|integer|min:' . config('movie.list_filters.min_year') . '|max:' . config('movie.list_filters.max_year');

        $validated = $request->validate([
            'page' => 'nullable|integer|min:1',
            'genre' => 'nullable|string|max:700',
            'risk' => 'nullable|string|max:20',
            // Old links with colors instead of risk levels
            'recommendation' => 'nullable|string|max:20',
            'year_from' => $yearRule,
            'year_to' => $yearRule,
            'rating' => 'nullable|numeric|min:0|max:10',
            'sort' => 'nullable|string|in:' . implode(',', array_column(MovieSort::cases(), 'value')),
            'type' => ['nullable', new Enum(MovieType::class)],
        ]);

        $filters = MovieListFilterData::fromQuery($validated);
        Validator::make(['genre' => $filters->genres], ['genre.*' => 'exists:genres,slug'])->validate();

        $data = $movieService->latestWithTimecodes(
            page: $validated['page'] ?? 1,
            filters: $filters
        );

        return new SuccessResource([
            'current_page' => $data['current_page'],
            'last_page' => $data['last_page'],
            'items' => MovieCardResource::collection($data['items']),
        ]);
    }
}
