<?php

namespace App\Http\Controllers\Api;

use App\Enums\MovieCompanyRole;
use App\Enums\MovieSort;
use App\Enums\RefreshMovieDataType;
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
use App\Services\CompanyService;
use App\Services\IMDB\ImdbService;
use App\Services\MovieSanctionService;
use App\Services\MovieService;
use App\Services\RefreshMovieDataService;
use App\Services\TimecodeService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class MovieController extends Controller
{
    public function __construct(
        protected MovieService $movieService
    ) {}

    /**
     * Search for movies by title.
     */
    public function search(Request $request)
    {
        return $this->searchResponse($request, ['movieId']);
    }

    /**
     * Search for movies by title (the movie ID is returned only with "with=movieId").
     * @deprecated used by old versions of the extension (API v2)
     */
    public function searchLegacy(Request $request)
    {
        return $this->searchResponse($request);
    }

    private function searchResponse(Request $request, array $alwaysWith = []): SuccessResource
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

        return new SuccessResource([
            'items' => MovieSearchResource::collection($this->movieService->searchTmdb(
                title: trim(urldecode($validated['q'])),
                page: $validated['page'] ?? 1,
                year: $validated['year'] ?? null,
                with: $with
            ))
        ]);
    }

    /**
     * Gives info about the movie if timecodes exist for the specified movie.
     */
    public function searchTimecodes(Request $request)
    {
        $validated = $request->validate([
            'q' => 'required|string',
            'year' => 'nullable|integer'
        ]);

        $data = $this->movieService->searchTimecodes(
            title: trim(urldecode($validated['q'])),
            year: $validated['year'] ?? null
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
        // Get the movie model
        $movie = $movieService->getOrImport(
            tmdbId: $tmdbId,
            ip: RequestManager::getIp($request)
        );

        if (!$movie) throw ApiException::notFound();

        return new SuccessResource([
            'id' => $movie->id,
            'slug' => $movie->slug,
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
        ImdbService $imdbService
    ): MovieCheckResource {
        // Get the count of bans/strikes
        $sanctionCounts = $sanctionService->getCounts($movie->id);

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
            sanctionCounts: $sanctionCounts
        );

        // Starts updating data if it is missing
        $refreshMovieDataTypes = [];
        if ($contentRatings->isEmpty()) $refreshMovieDataTypes[] = RefreshMovieDataType::IMDB_CONTENT_RATINGS;
        if ($distributors->isEmpty() || !$movie->rating_imdb) $refreshMovieDataTypes[] = RefreshMovieDataType::IMDB_INFO;
        if ($movie->aznude_slug === null) $refreshMovieDataTypes[] = RefreshMovieDataType::AZNUDE;
        if (!empty($refreshMovieDataTypes)) RefreshMovieDataService::dispatch($movie->id, $refreshMovieDataTypes);

        return new MovieCheckResource([
            'movie' => $movie,
            'productions' => $productions,
            'distributors' => $distributors,
            'sanctionCounts' => $sanctionCounts,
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
        ImdbService $imdbService
    ) {
        // Get the movie model
        $movie = $movieService->getOrImport(
            tmdbId: $tmdbId,
            ip: RequestManager::getIp($request)
        );

        if (!$movie) throw ApiException::notFound();

        $translation = $movieService->getTranslation($movie);
        $originalTranslation = $movieService->getOriginalTranslation($movie);

        // Get the count of bans/strikes
        $sanctionCounts = $sanctionService->getCounts($movie->id);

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
            sanctionCounts: $sanctionCounts
        );

        // Starts updating data if it is missing
        $refreshMovieDataTypes = [];
        if ($contentRatings->isEmpty()) $refreshMovieDataTypes[] = RefreshMovieDataType::IMDB_CONTENT_RATINGS;
        if ($distributors->isEmpty() || !$movie->rating_imdb) $refreshMovieDataTypes[] = RefreshMovieDataType::IMDB_INFO;
        if ($movie->aznude_slug === null) $refreshMovieDataTypes[] = RefreshMovieDataType::AZNUDE;
        if (!empty($refreshMovieDataTypes)) RefreshMovieDataService::dispatch($movie->id, $refreshMovieDataTypes);

        return new MovieDetailResource([
            'movie' => $movie,
            'translation' => $translation,
            'originalTranslation' => $originalTranslation,
            'productions' => $productions,
            'distributors' => $distributors,
            'sanctionCounts' => $sanctionCounts,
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
            'recommendation' => 'nullable|string|max:20',
            'year_from' => $yearRule,
            'year_to' => $yearRule,
            'rating' => 'nullable|numeric|min:0|max:10',
            'sort' => 'nullable|string|in:' . implode(',', array_column(MovieSort::cases(), 'value')),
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
