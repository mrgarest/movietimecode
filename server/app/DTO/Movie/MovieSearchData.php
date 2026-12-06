<?php

namespace App\DTO\Movie;

use App\Clients\TmdbClient;
use App\Enums\MovieType;
use Carbon\Carbon;

class MovieSearchData
{
    public function __construct(
        public ?int $tmdbId,
        public int $releaseYear,
        public string $title,
        public string $originalTitle,
        public ?string $posterUrl = null,
        public ?int $id = null,
        public ?int $timecodeId = null,
        public ?float $ratingImdb = null,
        public ?string $trailer = null,
        public ?string $slug = null,
        public MovieType $type = MovieType::MOVIE,
        public ?int $endYear = null,
    ) {}

    /**
     * Movie or TV series from the TMDB search.
     */
    public static function fromTmdb(array $data, MovieType $type = MovieType::MOVIE): self
    {
        $isTv = $type === MovieType::TV;

        return new self(
            id: null,
            tmdbId: $data['id'],
            type: $type,
            timecodeId: null,
            ratingImdb: null,
            releaseYear: Carbon::parse($isTv ? $data['first_air_date'] : $data['release_date'])->year,
            title: $isTv ? $data['name'] : $data['title'],
            originalTitle: $isTv ? $data['original_name'] : $data['original_title'],
            posterUrl: TmdbClient::getImageUrl('w200', str_replace('/', '', $data['poster_path'] ?? ''))
        );
    }

    public static function fromArray(array $data): self
    {
        return new self(
            id: $data['id'] ?? null,
            tmdbId: $data['tmdb_id'] ?? null,
            type: MovieType::tryFrom($data['type'] ?? '') ?? MovieType::MOVIE,
            ratingImdb: $data['rating_imdb'] ?? null,
            timecodeId: $data['timecode_id'] ?? null,
            releaseYear: $data['release_year'],
            endYear: $data['end_year'] ?? null,
            title: $data['title'],
            originalTitle: $data['original_title'],
            posterUrl: $data['poster_url'] ?? null,
            trailer: $data['trailer'] ?? null,
            slug: $data['slug'] ?? null,
        );
    }

    public function toArray(): array
    {
        return [
            'id' => $this->id,
            'slug' => $this->slug,
            'type' => $this->type->value,
            'tmdb_id' => $this->tmdbId,
            'rating_imdb' => $this->ratingImdb,
            'timecode_id' => $this->timecodeId,
            'release_year' => $this->releaseYear,
            'end_year' => $this->endYear,
            'title' => $this->title,
            'original_title' => $this->originalTitle,
            'poster_url' => $this->posterUrl,
            'trailer' => $this->trailer,
        ];
    }
}
