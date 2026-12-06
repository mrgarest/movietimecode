<?php

namespace App\Http\Resources\Movie;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class MovieCardResource extends JsonResource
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
        return [
            'id' => $this->id,
            'slug' => $this->slug,
            'type' => $this->type->value,
            'rating_imdb' => $this->ratingImdb,
            'release_year' => $this->releaseYear,
            'end_year' => $this->endYear,
            'title' => $this->title ?? $this->originalTitle,
            'poster_url' => $this->posterUrl,
            'trailer' => $this->trailer
        ];
    }
}
