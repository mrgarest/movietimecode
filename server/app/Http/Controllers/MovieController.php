<?php

namespace App\Http\Controllers;

use App\Enums\MovieCompanyRole;
use App\Enums\RefreshMovieDataType;
use App\DTO\Movie\MovieListFilterData;
use App\Http\Resources\Movie\MovieCardResource;
use App\Http\Resources\Movie\MovieDetailResource;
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
        string $slug,
        MovieService $movieService,
        MovieSanctionService $sanctionService,
        CompanyService $companyService,
        GenreService $genreService,
        ImdbService $imdbService
    ) {
        // Legacy URL with the TMDB ID (/movies/850165): a permanent redirect to the slug
        if (ctype_digit($slug)) {
            $movie = $movieService->getOrImport(tmdbId: (int) $slug, import: false);
            if (!$movie) throw new NotFoundHttpException();

            return redirect("/movies/{$movie->slug}", 301);
        }

        $movie = $movieService->getBySlug($slug);
        if (!$movie) throw new NotFoundHttpException();

        $translation = $movieService->getTranslation($movie);
        $originalTranslation = $movieService->getOriginalTranslation($movie);

        // Maximum count of added segments
        $sanctionCounts = $sanctionService->getCounts($movie->id);

        // Get companies for the movie
        $companies = $companyService->getForMovie($movie);
        $productions = $companies->where('role', MovieCompanyRole::PRODUCTION)->values();
        $distributors = $companies->where('role', MovieCompanyRole::DISTRIBUTOR)->values();

        // Get genres for the movie
        $genres = $genreService->getForMovie($movie);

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

        return Inertia::render('movies/detail', [
            'movie' => new MovieDetailResource([
                'movie' => $movie,
                'translation' => $translation,
                'originalTranslation' => $originalTranslation,
                'productions' => $productions,
                'distributors' => $distributors,
                'genres' => $genres,
                'sanctionCounts' => $sanctionCounts,
                'contentRatings' => $contentRatings,
                'recommendation' => $recommendation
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
