<?php

namespace App\Cache;

class MovieSanctionCacheKey
{
    private const ROT = 'movie.sanction.';

    public static function count(int $id): string
    {
        return self::ROT . 'count.' . $id;
    }

    public static function collectionMovies(int $collectionId): string
    {
        return self::ROT . 'collection_movies.' . $collectionId;
    }
}
