<?php

namespace App\Clients;

use App\Enums\MovieType;
use App\Helpers\Language;
use Illuminate\Http\Client\Pool;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;

class TmdbClient
{
    const API_BASE = "https://api.themoviedb.org/3";
    private ?string $token = null;

    public function __construct()
    {
        $this->token = config('services.tmdb.token');
    }

    public function withHeaders()
    {
        return Http::withHeaders([
            'Accept' => 'application/json',
        ])->withToken($this->token);
    }

    public function get(string $url, $query = null)
    {
        /** @var Response $response */
        $response = $this->withHeaders()->get($url, $query);
        return $response->successful() ? $response->json() : null;
    }

    /**
     * Search for movies and TV series by title in parallel.
     *
     * @return array{movie: array|null, tv: array|null}
     */
    public function searchMoviesAndTv($query, ?string $language = null, $page = 1, int|null $year = null): array
    {
        $language ??= Language::tmdbLocale(Language::fallback());

        $params = [
            'query' => $query,
            'include_adult' => 'false',
            'language' => $language,
            'page' => $page,
        ];

        $responses = Http::pool(fn(Pool $pool) => [
            $pool->as('movie')->acceptJson()->withToken($this->token)
                ->get(self::API_BASE . '/search/movie', $year != null ? [...$params, 'year' => $year] : $params),
            // A TV series is searched without the year: the year on a season page is the year of the season,
            // not of the first episode (the results are filtered by the year afterwards)
            $pool->as('tv')->acceptJson()->withToken($this->token)
                ->get(self::API_BASE . '/search/tv', $params),
        ]);

        $json = fn($response) => $response instanceof Response && $response->successful() ? $response->json() : null;

        return [
            'movie' => $json($responses['movie']),
            'tv' => $json($responses['tv']),
        ];
    }

    public function searchMovie($query, ?string $language = null, $page = 1, int|null $year = null)
    {
        $language ??= Language::tmdbLocale(Language::fallback());

        $queryParams = [
            'query' => $query,
            'include_adult' => 'false',
            'language' => $language,
            'page' => $page,
        ];
        if ($year != null) $queryParams['year'] = $year;
        return $this->get(self::API_BASE . '/search/movie', $queryParams);
    }

    /**
     * Details of the movie or TV series (for TV series together with external IDs).
     */
    public function details(MovieType $type, $id, ?string $language = null)
    {
        $language ??= Language::tmdbLocale(Language::fallback());

        $query = ['language' => $language];
        if ($type === MovieType::TV) $query['append_to_response'] = 'external_ids';

        return $this->get(self::API_BASE . "/{$type->value}/$id", $query);
    }

    /**
     * Details of several TV series in parallel.
     *
     * @param int[] $ids
     * @return array<int, array|null> TMDB ID => details (null if the request failed)
     */
    public function tvDetailsMany(array $ids, ?string $language = null): array
    {
        if (empty($ids)) return [];

        $language ??= Language::tmdbLocale(Language::fallback());

        $responses = Http::pool(fn(Pool $pool) => array_map(
            fn(int $id) => $pool->as((string) $id)->acceptJson()->withToken($this->token)
                ->get(self::API_BASE . "/tv/$id", ['language' => $language]),
            $ids
        ));

        $result = [];
        foreach ($ids as $id) {
            $response = $responses[(string) $id] ?? null;
            $result[$id] = $response instanceof Response && $response->successful() ? $response->json() : null;
        }

        return $result;
    }

    public function translations(MovieType $type, $id)
    {
        return $this->get(self::API_BASE . "/{$type->value}/$id/translations");
    }

    public function images(MovieType $type, $id)
    {
        return $this->get(self::API_BASE . "/{$type->value}/$id/images");
    }

    public function videos(MovieType $type, $id, ?string $language = null)
    {
        $language ??= Language::tmdbLocale(Language::fallback());

        return $this->get(self::API_BASE . "/{$type->value}/$id/videos", ['language' => $language]);
    }

    public function movieDetails($id, ?string $language = null)
    {
        return $this->details(MovieType::MOVIE, $id, $language);
    }

    public function movieTranslations($id)
    {
        return $this->translations(MovieType::MOVIE, $id);
    }

    public function movieImages($id)
    {
        return $this->images(MovieType::MOVIE, $id);
    }

    public function movieVideos($id, ?string $language = null)
    {
        return $this->videos(MovieType::MOVIE, $id, $language);
    }

    public function movieExternalIds($id)
    {
        return $this->get(self::API_BASE . "/movie/$id/external_ids");
    }

    /**
     * Details of a collection (series of movies) with the list of its movies.
     */
    public function collectionDetails($id, ?string $language = null)
    {
        $language ??= Language::tmdbLocale(Language::fallback());

        return $this->get(self::API_BASE . "/collection/$id", ['language' => $language]);
    }

    public static function getImageUrl(string $size, $path)
    {
        return $path ? "https://image.tmdb.org/t/p/$size/" . ltrim($path, '/') : null;
    }
}
