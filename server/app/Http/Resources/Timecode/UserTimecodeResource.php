<?php

namespace App\Http\Resources\Timecode;

use App\Clients\TmdbClient;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UserTimecodeResource extends JsonResource
{
    // Disable the standard ‘data’ wrapper
    public static $wrap = null;

    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $translation = $this->movie->translations->first();
        $original = $this->movie->originalTranslation;
        $posterPath = $translation?->poster_path ?? $original?->poster_path;

        return [
            'id' => $this->id,
            // A grouped TV series is deleted if all its episodes are deleted
            'is_deleted' => $this->when(
                $this->relationLoaded('episodes') ? $this->episodes->every(fn($e) => $e->trashed()) : $this->trashed(),
                true
            ),
            'user' => [
                'id' => $this->user->id,
                'username' => $this->user->username
            ],
            'movie' => [
                'id' => $this->movie->id,
                // For old versions of the extension (a link to the movie page)
                'tmdb_id' => $this->movie->tmdb_id,
                'slug' => $this->movie->slug,
                'type' => $this->movie->type->value,
                'release_year' => Carbon::parse($this->movie->release_date)->year,
                'title' => $translation?->title ?? $original?->title,
                'poster_url' => $posterPath ? TmdbClient::getImageUrl('w200', str_replace('/', '', $posterPath)) : null,
            ],
            // A TV series is grouped: the timecodes of all its episodes are in 'episodes'
            'season' => $this->relationLoaded('episodes') ? null : $this->season,
            'episode' => $this->relationLoaded('episodes') ? null : $this->episode,
            'episodes' => $this->when($this->relationLoaded('episodes'), fn() => $this->episodes->map(fn($e) => [
                'id' => $e->id,
                'season' => $e->season,
                'episode' => $e->episode,
                'is_deleted' => $e->trashed(),
                'segments_count' => (int) $e->segments_count,
                'used_count' => $e->used_count,
                'created_at' => $e->created_at->timestamp,
            ])->all()),
            'segments_count' => (int) $this->segments_count,
            'used_count' => $this->used_count,
            'created_at' => $this->created_at->timestamp,
            'updated_at' => $this->updated_at->timestamp
        ];
    }
}
