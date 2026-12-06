<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TvSeason extends Model
{
    protected $table = 'tv_seasons';

    protected $primaryKey = null;
    public $incrementing = false;
    public $timestamps = false;

    protected $fillable = [
        'movie_id',
        'season',
        'episode_count',
        'release_date',
    ];

    protected $casts = [
        'season' => 'integer',
        'episode_count' => 'integer',
        'release_date' => 'date',
    ];

    public function movie(): BelongsTo
    {
        return $this->belongsTo(Movie::class);
    }
}
