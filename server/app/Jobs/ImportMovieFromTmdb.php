<?php

namespace App\Jobs;

use App\Enums\MovieType;
use App\Exceptions\ApiException;
use App\Services\MovieService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

/**
 * Imports a movie from TMDB in the background.
 */
class ImportMovieFromTmdb implements ShouldQueue, ShouldBeUnique
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;

    /**
     * Seconds between the attempts when the sources do not answer.
     *
     * @var int[]
     */
    public array $backoff = [600, 3600];

    /**
     * The movies of a long series wait in the queue for up to a few hours.
     */
    public int $uniqueFor = 86400;

    public function __construct(
        public int $tmdbId,
        public MovieType $type = MovieType::MOVIE
    ) {}

    public function uniqueId(): string
    {
        return $this->type->value . '.' . $this->tmdbId;
    }

    public function handle(MovieService $movieService): void
    {
        try {
            $movieService->getOrImport($this->tmdbId, type: $this->type);
        } catch (ApiException) {
            // TMDB has no data to import the movie with (no release date): nothing to retry
        }
    }
}
