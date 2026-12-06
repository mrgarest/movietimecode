<?php

namespace App\Enums;

enum MovieType: string
{
    case MOVIE = 'movie';
    case TV = 'tv';

    /**
     * Path prefix of the page on the website.
     */
    public function pathPrefix(): string
    {
        return match ($this) {
            self::MOVIE => 'movies',
            self::TV => 'tv',
        };
    }
}
