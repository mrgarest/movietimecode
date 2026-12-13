<?php

namespace App\Http\Resources\Movie;

use App\Clients\TmdbClient;
use App\Helpers\MovieHelper;
use App\Http\Resources\SuccessResource;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

class MovieDetailResource extends SuccessResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $movie = $this->resource['movie'];
        $translation = $this->resource['translation'];
        $original = $this->resource['originalTranslation'] ?? null;
        $recommendation = $this->resource['recommendation'] ?? null;

        return [
            'id' => $movie->id,
            'tmdb_id' => $movie->tmdb_id,
            'slug' => $movie->slug,
            'type' => $movie->type->value,
            'rating_imdb' => $movie->rating_imdb,
            'title' => $translation?->title ?? $original?->title,
            'original_title' => $original?->title,
            'overview' => $translation?->overview ?? $original?->overview,
            'release' => $movie->release_date != null ? [
                'hazard' => MovieHelper::isNew($movie->newnessDate()),
                'release_date' => $movie->release_date->toDateString(),
                'end_date' => $movie->end_date?->toDateString(),
            ] : null,
            'productions' => $this->formatCompanies($this->resource['productions']),
            'distributors' => $this->formatCompanies($this->resource['distributors']),
            'genres' => $this->formatGenres(),
            'sanction_count' => $this->resource['sanctionCount'],
            // Another movie of the series has bans/strikes
            'collection_sanctioned' => $this->resource['collectionSanctioned'] ?? false,
            'recommendation' => $this->when($recommendation, fn() => $request->is('api/v2/*')
                // API v2 (old versions of the extension): only the color
                ? ['color' => $recommendation->color, 'message' => $recommendation->message]
                : ['risk_level' => $recommendation->riskLevel(), 'message' => $recommendation->message]),
            'imdb' => $movie->imdb_id != null ? [
                'id' => $movie->imdb_id,
                'content_ratings' => $this->formatContentRatings(),
            ] : null,
            'aznude' => $movie->aznude_slug != null ? [
                'is_nude' => $movie->aznude_is_nude,
                'url' => "https://www.aznude.com/view/movie/{$movie->aznude_slug[0]}/{$movie->aznude_slug}.html",
            ] : null,
            'poster_url' => TmdbClient::getImageUrl('w500', $translation?->poster_path ?? $original?->poster_path),
            'backdrop_url' => TmdbClient::getImageUrl('w500', $translation?->backdrop_path ?? $original?->backdrop_path),
            'trailer' => $translation?->trailer ?? $original?->trailer,
            'collection' => $this->formatCollection(),
        ];
    }

    private function formatCollection(): ?array
    {
        $collection = $this->resource['collection'] ?? null;
        $movies = $this->resource['collectionMovies'] ?? collect();
        if (!$collection || $movies->count() < 2) return null;

        return [
            'backdrop_url' => TmdbClient::getImageUrl('w780', $collection->backdrop_path),
            'movies' => MovieCardResource::collection($movies)->resolve(),
        ];
    }

    private function formatCompanies(Collection $companies): ?array
    {
        if ($companies->isEmpty()) return null;

        return $companies->map(fn($company) => [
            'id' => $company->id,
            'hazard_level' => $company->hazardLevel,
            'name' => $company->name
        ])->all();
    }

    private function formatGenres(): ?array
    {
        $genres = $this->resource['genres'] ?? collect();

        if ($genres->isEmpty()) return null;

        return $genres->map(fn($genre) => [
            'slug' => $genre->slug,
            'name' => $genre->name
        ])->all();
    }

    private function formatContentRatings(): ?array
    {
        $contentRatings = $this->resource['contentRatings'] ?? collect();

        if ($contentRatings->isEmpty()) return null;

        return $contentRatings->map(fn($rating) => [
            'content_id' => $rating->content->value,
            'level' => $rating->level
        ])->all();
    }
}
