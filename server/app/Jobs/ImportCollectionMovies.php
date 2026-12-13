<?php

namespace App\Jobs;

use App\Models\MovieCollection;
use App\Services\CollectionService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

/**
 * Checks a series for the movies that are not in the database yet and queues their import.
 */
class ImportCollectionMovies implements ShouldQueue, ShouldBeUnique
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;

    /**
     * Seconds between the attempts when TMDB does not answer.
     *
     * @var int[]
     */
    public array $backoff = [300, 1800];

    public function __construct(
        public int $collectionId
    ) {}

    public function uniqueId(): string
    {
        return (string) $this->collectionId;
    }

    public function handle(CollectionService $collectionService): void
    {
        $collection = MovieCollection::find($this->collectionId);
        if (!$collection || !$collectionService->needsMoviesImport($collection)) return;

        $collectionService->importMovies($collection);
    }
}
