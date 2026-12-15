<?php

namespace App\Services;

use App\Helpers\Language;
use App\Cache\TimecodeCacheKey;
use App\Clients\TmdbClient;
use App\DTO\Timecode\Editor\TimecodeEditData;
use App\DTO\Timecode\Editor\TimecodeSegmentEditData;
use App\DTO\Timecode\TimecodeAuthorData;
use App\DTO\Timecode\TimecodeData;
use App\DTO\Timecode\TimecodeEditorData;
use App\DTO\Timecode\TimecodeSegmentData;
use App\Exceptions\ApiException;
use App\Models\Movie;
use App\Models\MovieTimecode;
use App\Models\MovieTimecodeSegment;
use App\Models\MovieTimecodeTwitchContentClassification;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class TimecodeService
{
    /**
     * Returns the maximum number of segments among all users for a specific movie.
     * If there are no segments, returns null.
     * 
     * @param int $movieId
     * @return int|null
     */
    public function getMaxSegmentsCount(int $movieId): ?int
    {
        return Cache::remember(TimecodeCacheKey::maxSegmentsCount($movieId), Carbon::now()->addMinutes(5), function () use ($movieId) {
            $result = MovieTimecode::query()
                ->where('movie_id', $movieId)
                ->withCount('segments')
                ->orderByDesc('segments_count')
                ->first();

            return $result ? (int) $result->segments_count : null;
        });
    }

    /**
     * Get a collection of timecode authors with timecode information.
     * For TV series, the authors of all episodes are cached together and filtered by the episode, if it is given.
     *
     * @param int $movieId
     * @param int|null $season
     * @param int|null $episode
     * @return Collection<int, TimecodeAuthorData>
     */
    public function getAuthors(int $movieId, ?int $season = null, ?int $episode = null): Collection
    {
        $authors = $this->getAllAuthors($movieId);

        if ($season === null || $episode === null) return $authors;

        return $authors
            ->filter(fn(TimecodeAuthorData $a) => $a->season === $season && $a->episode === $episode)
            ->values();
    }

    /**
     * Episodes of a TV series for which there are timecodes, with the number of authors.
     *
     * @param int $movieId
     * @return Collection<int, array{season: int, episode: int, authors_count: int}>
     */
    public function getEpisodes(int $movieId): Collection
    {
        return $this->getAllAuthors($movieId)
            ->filter(fn(TimecodeAuthorData $a) => $a->season !== null && $a->episode !== null)
            ->groupBy(fn(TimecodeAuthorData $a) => $a->season . ':' . $a->episode)
            ->map(fn(Collection $items) => [
                'season' => $items->first()->season,
                'episode' => $items->first()->episode,
                'authors_count' => $items->count(),
            ])
            ->sortBy([['season', 'asc'], ['episode', 'asc']])
            ->values();
    }

    /**
     * Authors of all timecodes of the movie (of all episodes for TV series).
     *
     * @param int $movieId
     * @return Collection<int, TimecodeAuthorData>
     */
    private function getAllAuthors(int $movieId): Collection
    {
        $data = Cache::remember(TimecodeCacheKey::authors($movieId), Carbon::now()->addMinutes(5), function () use ($movieId) {
            return MovieTimecode::movieId($movieId)
                ->whereHas('user', fn($u) => $u->whereNull('deleted_at'))
                ->withCount('segments')
                ->with('user:id,username')
                ->orderByDesc('used_count')
                ->get()
                ->map(fn(MovieTimecode $tc) => TimecodeAuthorData::fromModel($tc)->toArray())
                ->all();
        });

        return collect($data)->map(fn(array $item) => TimecodeAuthorData::fromArray($item));
    }

    /**
     * Get timecodes for a movie from a specific author.
     *
     * @param int $timecodeId
     * @return TimecodeData|null
     */
    public function getTimecodes(int $timecodeId): ?TimecodeData
    {
        $data = Cache::remember(TimecodeCacheKey::timecodes($timecodeId), now()->addMinutes(10), function () use ($timecodeId) {
            $timecode = MovieTimecode::with(['twitchContentClassification', 'segments' => function ($query) {
                $query->orderBy('start_time');
            }])->find($timecodeId);

            if (!$timecode) {
                return null;
            }

            return [
                'id' => $timecode->id,
                'movie_id' => $timecode->movie_id,
                'content_classifications' => $timecode->twitchContentClassification->pluck('value')->toArray(),
                'segments' => $timecode->segments->map(fn($s) => TimecodeSegmentData::toArrayFromModel($s))->toArray()
            ];
        });

        if (!isset($data['segments'])) return null;

        return new TimecodeData(
            id: $data['id'],
            movieId: $data['movie_id'],
            contentClassifications: $data['content_classifications'] ?? null,
            segments: collect($data['segments'])->map(fn($s) => TimecodeSegmentData::fromArray($s))
        );
    }

    /**
     * Adds new timecodes to the database under a specific user if they have not previously added them to a specific movie.
     *
     * @param TimecodeEditData $data
     * @param Movie $movie
     * @param User $user
     */
    public function new(TimecodeEditData $data, Movie $movie, User $user)
    {
        [$season, $episode] = $this->resolveEpisode($movie, $data);

        // If timecodes have already been added earlier by this user (for TV series, to this episode), we return an error.
        $existingTimecode = MovieTimecode::withTrashed()
            ->userId($user->id)
            ->movieId($movie->id)
            ->episode($season, $episode)
            ->first();

        if ($existingTimecode) {
            if (!$existingTimecode->trashed()) throw ApiException::timecodesAlreadyExist();
            $existingTimecode->forceDelete();
        }

        DB::transaction(function () use ($data, $user, $movie, $season, $episode) {
            $timecode = MovieTimecode::create([
                'user_id' => $user->id,
                'movie_id' => $movie->id,
                'season' => $season,
                'episode' => $episode,
                'duration' => $data->duration
            ]);

            $now = Carbon::now();
            if ($data->segments->isNotEmpty()) {
                $segmentData = $data->segments->map(function (TimecodeSegmentEditData $segment) use ($user, $movie, $timecode, $now) {
                    return [
                        'user_id' => $user->id,
                        'movie_id' => $movie->id,
                        'timecode_id' => $timecode->id,
                        'tag_id' => $segment->tag->value,
                        'start_time' => $segment->startTime,
                        'end_time' => $segment->endTime,
                        'description' => $segment->description ? trim($segment->description) : null,
                        'created_at' => $now,
                        'updated_at' => $now
                    ];
                })->all();
                MovieTimecodeSegment::insert($segmentData);
            }

            if (!empty($data->contentClassifications)) {
                $classificationData = collect($data->contentClassifications)->map(function ($value) use ($user, $movie, $timecode, $now) {
                    return [
                        'user_id' => $user->id,
                        'movie_id' => $movie->id,
                        'timecode_id' => $timecode->id,
                        'value' => $value,
                        'created_at' => $now,
                        'updated_at' => $now
                    ];
                })->toArray();
                MovieTimecodeTwitchContentClassification::insert($classificationData);
            }
        });

        // Clearing the timecode cache
        Cache::forget(TimecodeCacheKey::authors($movie->id));

        // Sending a notification about a new timecodes.
        (new TelegramNotificationService())->newTimecodesAdded($user, $movie, $data->segments->count());
    }

    /**
     * The episode of the timecodes: required for TV series, always null for movies.
     *
     * @param Movie $movie
     * @param TimecodeEditData $data
     * @return array{0: int|null, 1: int|null} [season, episode]
     */
    private function resolveEpisode(Movie $movie, TimecodeEditData $data): array
    {
        if (!$movie->isTv()) return [null, null];

        if ($data->season === null || $data->episode === null) throw ApiException::badRequest();

        return [$data->season, $data->episode];
    }

    /**
     * Editing existing timecodes for a movie.
     *
     * @param TimecodeEditData $data
     * @param User $user
     * @param int $timecodeId
     * @param MovieService $movieService
     */
    public function edit(TimecodeEditData $data, User $user, int $timecodeId)
    {
        $timecode = MovieTimecode::when($user->isAdmin(), function ($query) {
            return $query->withTrashed();
        })->with(['segments', 'twitchContentClassification'])->find($timecodeId);

        if (!$timecode) throw ApiException::notFound();

        if ($user->id !== $timecode->user_id && !$user->isAdmin()) throw ApiException::permissionDenied();

        [$season, $episode] = $this->resolveEpisode($timecode->movie, $data);

        // The episode of a TV series has changed: the author must not have other timecodes for the new episode
        $episodeChanged = $timecode->season !== $season || $timecode->episode !== $episode;
        if ($episodeChanged && MovieTimecode::userId($timecode->user_id)->movieId($timecode->movie_id)->episode($season, $episode)->exists()) {
            throw ApiException::timecodesAlreadyExist();
        }

        DB::transaction(function () use ($user, $timecode, $data, $season, $episode, $episodeChanged) {
            // Recovery if timecodes have been deleted
            if ($timecode->trashed() && $user->isAdmin()) {
                $timecode->restore();
            }

            // Update the duration and the episode if they have changed
            if ($timecode->duration !== $data->duration || $episodeChanged) {
                $timecode->update(['duration' => $data->duration, 'season' => $season, 'episode' => $episode]);
            }


            // --- SEGMENT UPDATES ---
            $existingSegments = $timecode->segments;

            // Get the IDs of segments that arrived in data (for updating)
            $dtoSegmentIds = $data->segments->map(fn($s) => $s->id)->filter()->toArray();

            // Deletion of segments that are not in the new list
            $idsToDelete = $existingSegments->pluck('id')->diff($dtoSegmentIds);
            if ($idsToDelete->isNotEmpty()) {
                MovieTimecodeSegment::whereIn('id', $idsToDelete)->delete();
            }

            // Updates and creation
            $now = Carbon::now();
            $newSegments = [];

            /** @var TimecodeSegmentEditData $segment */
            foreach ($data->segments as $segment) {

                // Data array for creation and updating
                $item = [
                    'tag_id' => $segment->tag->value,
                    'start_time' => $segment->startTime,
                    'end_time' => $segment->endTime,
                    'description' => $segment->description ? trim($segment->description) : null
                ];

                if ($segment->id) {
                    // Updating existing segments
                    MovieTimecodeSegment::where('id', $segment->id)->update($item);
                } else {
                    // Forming an array for mass creation
                    $newSegments[] = array_merge([
                        'user_id' => $timecode->user_id,
                        'movie_id' => $timecode->movie_id,
                        'timecode_id' => $timecode->id,
                        'action_id' => null,
                        'created_at' => $now,
                        'updated_at' => $now
                    ], $item);
                }
            }

            // Mass creation of new segments
            if (!empty($newSegments)) {
                MovieTimecodeSegment::insert($newSegments);
            }
            // -------------------------------------------


            // --- CONTENT CLASSIFICATION UPDATE FOR TWITCH ---
            $existingClassifications = $timecode->twitchContentClassification;
            $existingValues = $existingClassifications->pluck('value')->toArray();
            $newValues = $data->contentClassifications ?? [];

            // Decide which ones to delete
            $valuesToDelete = array_diff($existingValues, $newValues);
            if (!empty($valuesToDelete)) {
                MovieTimecodeTwitchContentClassification::timecodeId($timecode->id)
                    ->whereIn('value', $valuesToDelete)
                    ->delete();
            }

            // Deciding which ones to add
            $valuesToAdd = array_diff($newValues, $existingValues);
            if (!empty($valuesToAdd)) {
                $now = now();
                $insertData = array_map(fn($val) => [
                    'user_id' => $timecode->user_id,
                    'movie_id' => $timecode->movie_id,
                    'timecode_id' => $timecode->id,
                    'value' => $val,
                    'created_at' => $now,
                    'updated_at' => $now
                ], $valuesToAdd);

                MovieTimecodeTwitchContentClassification::insert($insertData);
            }
            // -------------------------------------------

            $timecode->touch();

            // Clearing the timecode cache
            Cache::forget(TimecodeCacheKey::authors($timecode->movie_id));
            Cache::forget(TimecodeCacheKey::timecodes($timecode->id));
        });
    }

    /**
     * Get information for the timecode editor.
     *
     * @param User $user
     * @param int $timecodeId
     * @param string $langCode
     * @return TimecodeEditorData|null
     */
    /**
     * Timecodes of the author of the timecode for the same movie (episodes of a TV series),
     * with the same access as the editor: the author or an admin.
     *
     * @return Collection<int, array{id: int, season: int|null, episode: int|null}>|null
     */
    public function authorEpisodes(User $user, int $timecodeId): ?Collection
    {
        $timecode = MovieTimecode::when($user->isAdmin(), fn($q) => $q->withTrashed())
            ->find($timecodeId, ['id', 'user_id', 'movie_id']);
        if (!$timecode) return null;

        if ($user->id !== $timecode->user_id && !$user->isAdmin()) throw ApiException::permissionDenied();

        // Deleted episodes are not offered (an admin still sees the opened one, even if it is deleted)
        return MovieTimecode::withTrashed()
            ->where(fn($q) => $q->whereNull('deleted_at')->orWhere('id', $timecode->id))
            ->movieId($timecode->movie_id)
            ->userId($timecode->user_id)
            ->orderBy('season')
            ->orderBy('episode')
            ->get(['id', 'season', 'episode'])
            ->map(fn(MovieTimecode $t) => ['id' => $t->id, 'season' => $t->season, 'episode' => $t->episode]);
    }

    public function editor(User $user, int $timecodeId, ?string $langCode = null): ?TimecodeEditorData
    {
        $langCode ??= Language::default();

        $timecode = MovieTimecode::when($user->isAdmin(), function ($query) {
            return $query->withTrashed();
        })->with([
            'segments' => fn($q) => $q->orderBy('start_time'),
            'twitchContentClassification',
            'movie.translations' => function ($q) use ($langCode) {
                $q->whereIn('lang_code', Language::withFallback($langCode));
            },
            'movie.originalTranslation',
        ])->find($timecodeId);

        if (!$timecode) return null;

        if ($user->id !== $timecode->user_id && !$user->isAdmin()) throw ApiException::permissionDenied();

        $movie = $timecode->movie;

        // Determine translation (Current language -> English)
        $translation = $movie->translations->firstWhere('lang_code', $langCode) ?? $movie->translations->firstWhere('lang_code', Language::fallback());

        $original = $movie->originalTranslation;
        $posterPath = $translation?->poster_path ?? $original?->poster_path;

        return new TimecodeEditorData(
            id: $timecode->id,
            movieId: $timecode->movie_id,
            duration: $timecode->duration,
            releaseYear: $movie->release_date?->year,
            title: $translation?->title ?? $original?->title,
            originalTitle: $original?->title,
            posterUrl: $posterPath ? TmdbClient::getImageUrl('w200', str_replace('/', '', $posterPath)) : null,
            contentClassifications: $timecode->twitchContentClassification->pluck('value')->toArray(),
            segments: $timecode->segments->map(fn($s) => TimecodeSegmentData::fromModel($s)),
            type: $movie->type,
            season: $timecode->season,
            episode: $timecode->episode
        );
    }

    /**
     * Deleting timecodes.
     *
     * @param User $user
     * @param int $timecodeId
     * @param bool $force
     * @return bool
     */
    public function delete(User $user, int $timecodeId, bool $force = false): bool
    {
        $timecode = MovieTimecode::withTrashed()->find($timecodeId);
        if (!$timecode) return true;

        if ($user->id !== $timecode->user_id && !$user->isAdmin()) throw ApiException::permissionDenied();

        $movieId = $timecode->movie_id;

        if ($force && $user->isAdmin()) {
            $result = $timecode->forceDelete();
        } else {
            $result = $timecode->delete();
        }

        // Clearing the timecode cache
        Cache::forget(TimecodeCacheKey::authors($movieId));
        Cache::forget(TimecodeCacheKey::timecodes($timecode->id));

        return $result;
    }

    /**
     * Timecodes, newest first. Timecodes of one TV series from one author are grouped into one item:
     * the item is the latest timecode of the series, with the 'episodes' relation (all timecodes of the series)
     * and the sums of segments_count and used_count.
     */
    public function getLatestPaginated(int $page = 1, ?string $langCode = null, ?User $user = null, string $sortBy = 'latest', bool $canSeeTrashed = false): LengthAwarePaginator
    {
        $langCode ??= Language::default();

        // A TV series is one group per author, every movie timecode is a separate group
        $groupKey = "CASE WHEN movies.type = 'tv' THEN 0 ELSE movie_tcs.id END";
        $segmentsCount = '(SELECT COUNT(*) FROM movie_tc_segments WHERE movie_tc_segments.timecode_id = movie_tcs.id)';

        $groups = DB::table('movie_tcs')
            ->join('movies', 'movies.id', '=', 'movie_tcs.movie_id')
            ->when(!$canSeeTrashed, fn($q) => $q->whereNull('movie_tcs.deleted_at'))
            ->when($user, fn($q, $user) => $q->where('movie_tcs.user_id', $user->id))
            ->groupBy(DB::raw($groupKey), 'movie_tcs.user_id', 'movie_tcs.movie_id')
            ->select([
                // The group is shown by its latest not deleted timecode (a deleted one if all are deleted)
                DB::raw('COALESCE(MAX(movie_tcs.id) FILTER (WHERE movie_tcs.deleted_at IS NULL), MAX(movie_tcs.id)) as id'),
                DB::raw('MAX(movie_tcs.created_at) as latest_at'),
                // Deleted episodes are only counted when the whole group is deleted
                DB::raw("COALESCE(SUM($segmentsCount) FILTER (WHERE movie_tcs.deleted_at IS NULL), SUM($segmentsCount)) as segments_sum"),
                DB::raw('COALESCE(SUM(movie_tcs.used_count) FILTER (WHERE movie_tcs.deleted_at IS NULL), SUM(movie_tcs.used_count)) as used_sum'),
                DB::raw("BOOL_OR(movies.type = 'tv') as is_tv"),
            ])
            ->orderByDesc(match ($sortBy) {
                'segments' => 'segments_sum',
                'usage' => 'used_sum',
                default => 'latest_at',
            })
            ->orderByDesc('id')
            ->paginate(20, ['*'], 'page', $page);

        $ids = collect($groups->items())->pluck('id');

        $timecodes = MovieTimecode::query()
            ->withTrashed()
            ->withCount('segments')
            ->with([
                'user:id,username',
                'movie' => function ($query) use ($langCode) {
                    $query->with([
                        'translations' => fn($q) => $q
                            ->whereIn('lang_code', Language::withFallback($langCode))
                            ->orderByRaw('lang_code = ? DESC', [$langCode]),
                        'originalTranslation',
                    ]);
                },
            ])
            ->whereIn('id', $ids)
            ->get()
            ->keyBy('id');

        // All episodes of the grouped TV series
        $tvGroups = $timecodes->filter(fn(MovieTimecode $t) => $t->movie?->isTv());
        $episodes = $tvGroups->isEmpty() ? collect() : MovieTimecode::query()
            ->when($canSeeTrashed, fn($q) => $q->withTrashed())
            ->withCount('segments')
            ->whereIn('movie_id', $tvGroups->pluck('movie_id')->unique())
            ->whereIn('user_id', $tvGroups->pluck('user_id')->unique())
            ->orderBy('season')
            ->orderBy('episode')
            ->get(['id', 'movie_id', 'user_id', 'season', 'episode', 'used_count', 'created_at', 'updated_at', 'deleted_at'])
            ->groupBy(fn(MovieTimecode $t) => $t->user_id . ':' . $t->movie_id);

        $items = collect($groups->items())->map(function ($group) use ($timecodes, $episodes) {
            $timecode = $timecodes->get($group->id);
            if (!$timecode) return null;

            if ($group->is_tv) {
                $timecode->setRelation('episodes', $episodes->get($timecode->user_id . ':' . $timecode->movie_id, collect())->values());
                $timecode->segments_count = (int) $group->segments_sum;
                $timecode->used_count = (int) $group->used_sum;
            }

            return $timecode;
        })->filter()->values();

        return $groups->setCollection($items);
    }
}
