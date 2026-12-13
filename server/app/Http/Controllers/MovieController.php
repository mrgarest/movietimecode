<?php

namespace App\Http\Controllers;

use App\Enums\MovieCompanyRole;
use App\DTO\Movie\MovieListFilterData;
use App\Http\Resources\Movie\MovieCardResource;
use App\Http\Resources\Movie\MovieDetailResource;
use App\Services\CollectionService;
use App\Services\CompanyService;
use App\Services\GenreService;
use App\Services\IMDB\ImdbService;
use App\Services\MovieSanctionService;
use App\Services\MovieService;
use App\Services\RefreshMovieDataService;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

class MovieController extends Controller
{
    public function detail(
        Request $request,
        string $slug,
        MovieService $movieService,
        MovieSanctionService $sanctionService,
        CompanyService $companyService,
        GenreService $genreService,
        ImdbService $imdbService,
        CollectionService $collectionService
    ) {
        // Legacy URL with the TMDB ID (/movies/850165): a permanent redirect to the slug
        if ($request->segment(1) === 'movies' && ctype_digit($slug)) {
            $movie = $movieService->getOrImport(tmdbId: (int) $slug, import: false);
            if (!$movie) throw new NotFoundHttpException();

            return redirect($movie->path(), 301);
        }

        $movie = $movieService->getBySlug($slug);
        if (!$movie) throw new NotFoundHttpException();

        // A movie on /tv/... or a TV series on /movies/...: a permanent redirect to the right path
        if ($request->segment(1) !== $movie->type->pathPrefix()) return redirect($movie->path(), 301);

        $translation = $movieService->getTranslation($movie);
        $originalTranslation = $movieService->getOriginalTranslation($movie);

        // Get the count of sanctions
        $sanctionCount = $sanctionService->getCount($movie->id);
        $collectionSanctioned = $sanctionService->hasCollectionSanctions($movie);

        // Get companies for the movie
        $companies = $companyService->getForMovie($movie);
        $productions = $companies->where('role', MovieCompanyRole::PRODUCTION)->values();
        $distributors = $companies->where('role', MovieCompanyRole::DISTRIBUTOR)->values();

        // Get genres for the movie
        $genres = $genreService->getForMovie($movie);

        // Get content ratings
        $contentRatings = $imdbService->getContentRatings($movie);

        // Movies of the series the ones that are not in the database yet are imported in the background
        $collection = $collectionService->checkForMovie($movie);
        $collectionMovies = $collection ? $collectionService->getMovies($collection) : collect();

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

        return Inertia::render('movies/detail', [
            'movie' => new MovieDetailResource([
                'movie' => $movie,
                'translation' => $translation,
                'originalTranslation' => $originalTranslation,
                'productions' => $productions,
                'distributors' => $distributors,
                'genres' => $genres,
                'sanctionCount' => $sanctionCount,
                'collectionSanctioned' => $collectionSanctioned,
                'contentRatings' => $contentRatings,
                'recommendation' => $recommendation,
                'collection' => $collection,
                'collectionMovies' => $collectionMovies,
            ])->resolve()
        ]);
    }

    public function withTimecodes(Request $request, MovieService $movieService, GenreService $genreService)
    {
        $filters = MovieListFilterData::fromQuery($request->query());

        // Unknown genres are ignored
        $selectedGenres = collect($filters->genres)
            ->map(fn(string $slug) => $genreService->getBySlug($slug))
            ->filter()
            ->values();
        $filters->genres = $selectedGenres->pluck('slug')->all();

        $data = $movieService->latestWithTimecodes(page: 1, filters: $filters);

        return Inertia::render('movies/with-timecodes', [
            'filters' => $filters->toArray(),
            'selectedGenres' => $selectedGenres->map->toArray()->all(),
            'genres' => $genreService->getWithTimecodes()->map->toArray()->all(),
            'yearRange' => [
                'min' => config('movie.list_filters.min_year'),
                'max' => config('movie.list_filters.max_year'),
            ],
            'movies' => [
                'current_page' => $data['current_page'],
                'last_page' => $data['last_page'],
                'items' => MovieCardResource::collection($data['items'])->resolve(),
            ]
        ]);
    }
}
