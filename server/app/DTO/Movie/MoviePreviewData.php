<?php

namespace App\DTO\Movie;

use App\Enums\MovieType;

class MoviePreviewData
{
    public function __construct(
        public int $id,
        public MovieType $type,
        public int $releaseYear,
        public string $originalTitle,
        public ?string $title = null,
        public ?string $posterPath = null,
        // Year of the last episode of a TV series (null while it is airing)
        public ?int $endYear = null
    ) {}
}
