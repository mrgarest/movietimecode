<?php

namespace App\DTO\Tv;

use App\Models\TvSeason;

/**
 * Season of a TV series.
 */
class TvSeasonData
{
    public function __construct(
        public int $season,
        public int $episodeCount,
        public ?string $releaseDate = null,
    ) {}

    public static function fromModel(TvSeason $season): self
    {
        return new self(
            season: $season->season,
            episodeCount: $season->episode_count,
            releaseDate: $season->release_date?->toDateString(),
        );
    }

    public function toArray(): array
    {
        return [
            'season' => $this->season,
            'episode_count' => $this->episodeCount,
            'release_date' => $this->releaseDate,
        ];
    }
}
