<?php

namespace App\Models;

use App\Enums\MovieType;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Movie extends Model
{
    use HasFactory;
    protected $fillable = [
        'storage_id',
        'slug',
        'type',
        'tmdb_id',
        'collection_id',
        'imdb_id',
        'lang_code',
        'duration',
        'rating_imdb',
        'release_date',
        'end_date',
        'seasons_count',
        'aznude_is_nude',
        'aznude_slug',
        'created_at',
        'updated_at',
    ];

    protected $casts = [
        'storage_id' => 'int',
        'slug' => 'string',
        'type' => MovieType::class,
        'tmdb_id' => 'int',
        'collection_id' => 'int',
        'imdb_id' => 'string',
        'duration' => 'int',
        'lang_code' => 'string',
        'release_date' => 'date',
        'end_date' => 'date',
        'seasons_count' => 'int',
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

    /**
     * Path of the movie page on the website: /movies/{slug} or /tv/{slug}.
     */
    public function path(): string
    {
        return '/' . ($this->type ?? MovieType::MOVIE)->pathPrefix() . '/' . $this->slug;
    }

    public function isTv(): bool
    {
        return $this->type === MovieType::TV;
    }

    /**
     * A TV series that is still airing (the date of the last episode is set only for finished series).
     */
    public function isAiring(): bool
    {
        return $this->isTv() && $this->end_date === null;
    }

    /**
     * The date by which the movie is considered new: = for TV series, the date of the last episode (today while it is still airing).
     */
    public function newnessDate(): ?Carbon
    {
        if ($this->isAiring()) return Carbon::today();

        return $this->end_date ?? $this->release_date;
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

    /**
     * Seasons of a TV series.
     */
    public function tvSeasons()
    {
        return $this->hasMany(TvSeason::class)->orderBy('season');
    }

    public function translations()
    {
        return $this->hasMany(MovieTranslation::class);
    }

    public function sanctions()
    {
        return $this->hasMany(MovieSanction::class);
    }

    public function collection()
    {
        return $this->belongsTo(MovieCollection::class, 'collection_id');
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

    public function scopeTmdbId(Builder $query, int $tmdbId, MovieType $type = MovieType::MOVIE): Builder
    {
        return $query->where('type', $type->value)->where('tmdb_id', $tmdbId);
    }

    public function scopeTmdbIds(Builder $query, array $tmdbIds, MovieType $type = MovieType::MOVIE): Builder
    {
        return $query->where('type', $type->value)->whereIn('tmdb_id', $tmdbIds);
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
            $from = ($year - 1) . "-01-01";
            $to = ($year + 1) . "-12-31";

            $q->where(fn(Builder $q) => $q
                ->whereBetween('release_date', [$from, $to])
                // A TV series: the year of any season (pages of seasons have the year of the season)
                ->orWhere(fn(Builder $q) => $q
                    ->where('type', MovieType::TV->value)
                    ->where('release_date', '<=', $to)
                    ->where(fn(Builder $q) => $q->whereNull('end_date')->orWhere('end_date', '>=', $from))));
        });
    }
}
