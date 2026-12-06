<?php

namespace App\Services;

use App\Clients\TmdbClient;
use App\DTO\Tv\TvSeasonData;
use App\Models\Movie;
use App\Models\TvSeason;
use Illuminate\Support\Collection;

/**
 * Seasons of TV series (for choosing the episode of timecodes).
 */
class TvSeasonService
{
    public function __construct(
        protected TmdbClient $tmdbClient,
        protected MovieService $movieService,
    ) {}

    /**
     * Seasons of the TV series from the database.
     *
     * @return Collection<int, TvSeasonData>|null null if there are no seasons and TMDB did not respond
     */
    public function seasons(Movie $movie): ?Collection
    {
        $seasons = TvSeason::where('movie_id', $movie->id)->orderBy('season')->get();

        if ($seasons->isEmpty()) {
            $details = $this->tmdbClient->details($movie->type, $movie->tmdb_id);
            if (!$details) return null;

            $this->movieService->syncTvSeasons($movie->id, $details['seasons'] ?? []);
            $seasons = TvSeason::where('movie_id', $movie->id)->orderBy('season')->get();
        }

        return $seasons
            ->map(fn(TvSeason $s) => TvSeasonData::fromModel($s));
    }
}
