<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Movie extends Model
{
    use HasFactory;
    protected $fillable = [
        'storage_id',
        'slug',
        'tmdb_id',
        'imdb_id',
        'lang_code',
        'duration',
        'rating_imdb',
        'release_date',
        'aznude_is_nude',
        'aznude_slug',
        'created_at',
        'updated_at',
    ];

    protected $casts = [
        'storage_id' => 'int',
        'slug' => 'string',
        'tmdb_id' => 'int',
        'imdb_id' => 'string',
        'duration' => 'int',
        'lang_code' => 'string',
        'release_date' => 'date',
        'rating_imdb' => 'float',
        'aznude_is_nude' => 'boolean',
        'aznude_slug' => 'string',
        'created_at' => 'datetime',
        'updated_at' => 'datetime',
    ];

    public static function fromCache(array $attributes): self
    {
        $instance = new static;
        $instance->setRawAttributes($attributes, true);
        $instance->exists = true;
        return $instance;
    }

    public function toCache(): array
    {
        return $this->getRawOriginal();
    }

    public function imdbContentRatings()
    {
        return $this->hasMany(ImdbContentRating::class, 'movie_id', 'id');
    }

    public function companies()
    {
        return $this->hasMany(MovieCompany::class);
    }

    public function timecodes()
    {
        return $this->hasMany(MovieTimecode::class);
    }

    public function timecodeSegments()
    {
        return $this->hasMany(MovieTimecodeSegment::class);
    }

    public function translations()
    {
        return $this->hasMany(MovieTranslation::class);
    }

    public function sanctions()
    {
        return $this->hasMany(MovieSanction::class);
    }

    public function genres()
    {
        return $this->belongsToMany(Genre::class);
    }

    public function originalTranslation()
    {
        return $this->hasOne(MovieTranslation::class)
            ->whereRaw('movie_translations.lang_code = (SELECT lang_code FROM movies WHERE id = movie_translations.movie_id LIMIT 1)');
    }

    public function scopeSlug(Builder $query, string $slug): Builder
    {
        return $query->where('slug', $slug);
    }

    public function scopeTmdbId(Builder $query, int $tmdbId): Builder
    {
        return $query->where('tmdb_id', $tmdbId);
    }

    public function scopeTmdbIds(Builder $query, array $tmdbIds): Builder
    {
        return $query->whereIn('tmdb_id', $tmdbIds);
    }

    /**
     * Scope for searching for a movie by titles list and release year.
     */
    public function scopeFindByTitlesYear(Builder $query, array $titles, ?int $year = null): Builder
    {
        return $query->where(function (Builder $q) use ($titles) {
            foreach ($titles as $t) {
                $t = trim($t);
                $q->orWhereHas('translations', fn($tr) => $tr->whereRaw('unaccent(title) ILIKE unaccent(?)', ["%{$t}%"]));
            }
        })->when($year, function (Builder $q, $year) {
            $q->whereBetween('release_date', [
                ($year - 1) . "-01-01",
                ($year + 1) . "-12-31"
            ]);
        });
    }
}
