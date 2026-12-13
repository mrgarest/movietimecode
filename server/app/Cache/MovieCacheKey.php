<?php

namespace App\Cache;

use App\Enums\MovieType;
use App\Enums\RefreshMovieDataType;

class MovieCacheKey
{
    private const ROT = 'movie.';

    public static function searchTmdb(string $title, int $page = 1, ?int $year = null): string
    {
        return  self::ROT . 'search.tmdb.v2.' . md5($title) . '.' . $page . ($year != null ? '.' . $year : '');
    }

    public static function preview(string $title, ?int $year = null, ?MovieType $type = null): string
    {
        return  self::ROT . 'search.' . ($type ? $type->value . '.' : '') . md5($title) . ($year != null ? '.' . $year : '');
    }

    public static function collectionMovies(int $collectionId, string $langCode): string
    {
        return self::ROT . 'collection.movies.' . $collectionId . '.' . $langCode;
    }

    public static function collectionImportScheduled(int $collectionId): string
    {
        return self::ROT . 'collection.import_scheduled.' . $collectionId;
    }

    public static function tvEndYear(int $tmdbId): string
    {
        return self::ROT . 'tv.end_year.' . $tmdbId;
    }

    public static function externalTmdbId(int $id, MovieType $type = MovieType::MOVIE): string
    {
        return  self::ROT . 'external.tmdb.' . $type->value . '.' . $id;
    }

    public static function id(int $id): string
    {
        return  self::ROT . 'id.' . $id;
    }

    public static function slug(string $slug): string
    {
        return  self::ROT . 'slug.' . md5($slug);
    }

    public static function translations(int $id): string
    {
        return  self::ROT . 'translations.' . $id;
    }

    public static function latestChecked(string $langCode): string
    {
        return  self::ROT . 'latest.checked.' . $langCode;
    }

    public static function latestWithTimecodes(int $page, int $limit, string $langCode, string $filtersKey): string
    {
        return  self::ROT . 'latest.timecodes.' . $page . '.' . $limit . '.' . $langCode . '.' . $filtersKey;
    }

    public static function refreshData(int $movieId, RefreshMovieDataType $type): string
    {
        return self::ROT . 'refresh_data.' . $movieId . '.' . $type->value;
    }
}
