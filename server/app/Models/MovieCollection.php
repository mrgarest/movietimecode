<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

class MovieCollection extends Model
{
    protected $fillable = [
        'tmdb_id',
        'backdrop_path',
        'checked_at',
    ];

    protected $casts = [
        'tmdb_id' => 'int',
        'backdrop_path' => 'string',
        'checked_at' => 'datetime',
        'created_at' => 'datetime',
        'updated_at' => 'datetime',
    ];

    public function movies()
    {
        return $this->hasMany(Movie::class, 'collection_id');
    }

    public function scopeTmdbId(Builder $query, int $tmdbId): Builder
    {
        return $query->where('tmdb_id', $tmdbId);
    }
}
