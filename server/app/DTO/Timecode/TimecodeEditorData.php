<?php

namespace App\DTO\Timecode;

use App\Enums\MovieType;
use Illuminate\Support\Collection;

readonly class TimecodeEditorData
{
    public function __construct(
        public int $id,
        public int $movieId,
        public int $duration,
        public int $releaseYear,
        public string $title,
        public string $originalTitle,
        public ?string $posterUrl,

        /** @var Collection<int, TimecodeSegmentData> */
        public Collection $segments,

        /** @var array<int>|null */
        public ?array $contentClassifications = null,

        public MovieType $type = MovieType::MOVIE,

        // Episode of a TV series
        public ?int $season = null,
        public ?int $episode = null,
    ) {}

    public static function fromArray(array $data): self
    {
        return new self(
            id: $data['id'],
            movieId: $data['movie_id'],
            duration: $data['duration'],
            releaseYear: $data['release_year'],
            title: $data['title'],
            originalTitle: $data['original_title'],
            posterUrl: $data['poster_url'] ?? null,
            contentClassifications: $data['content_classifications'] ?? null,
            type: MovieType::tryFrom($data['type'] ?? '') ?? MovieType::MOVIE,
            season: $data['season'] ?? null,
            episode: $data['episode'] ?? null,
            segments: collect($data['segments'])->map(fn($s) => TimecodeSegmentData::fromArray($s))
        );
    }
}
