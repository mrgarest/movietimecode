<?php

namespace App\Helpers;

use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

class MovieHelper
{
    /**
     * Splitting a title into several titles, if there are several.
     *
     * @param string $title
     * @return Collection
     */
    public static function getTitles(string $title): Collection
    {
        $titles = collect(explode(' / ', $title))
            ->map(fn($t) => trim($t))
            ->filter()
            ->prepend($title);

        // Pages of TV series seasons: "Supernatural 2 сезон", "Supernatural Season 2", "Supernatural (сезон 2)"
        return $titles
            ->merge($titles->map(fn($t) => self::withoutSeason($t)))
            ->filter()
            ->unique()
            ->values();
    }

    /**
     * Title without the season of a TV series: "Надприродне 2 сезон" -> "Надприродне".
     */
    public static function withoutSeason(string $title): string
    {
        $title = preg_replace('/[\s,:\-–—(\[]*\d+[\s\-]*(?:й|ий)?\s*(?:сезон|season)\b.*$/iu', '', $title);
        $title = preg_replace('/[\s,:\-–—(\[]*(?:сезон|season)\s*\d+.*$/iu', '', $title);

        return trim($title);
    }

    /**
     * Movies released after this date are "new" (config movie.new_movie_years).
     */
    public static function newSince(): Carbon
    {
        return Carbon::now()->subYears(config('movie.new_movie_years'));
    }

    /**
     * Whether the movie is "new" by its release date.
     */
    public static function isNew(?Carbon $releaseDate): bool
    {
        return $releaseDate !== null && $releaseDate->gt(self::newSince());
    }

    /**
     * Base slug of the movie page.
     */
    public static function slugBase(?string $title, ?int $year = null): string
    {
        $slug = rtrim(Str::limit(Str::slug((string) $title), 80, ''), '-');
        if ($slug === '') $slug = 'movie';
        if ($year) return "{$slug}-{$year}";

        return ctype_digit($slug) ? "movie-{$slug}" : $slug;
    }

    /**
     * Slug with a random suffix of 4 characters for duplicates.
     */
    public static function slugWithSuffix(string $base): string
    {
        return $base . '-' . Str::lower(Str::random(4));
    }
}
