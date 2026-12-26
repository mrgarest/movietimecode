<?php

namespace App\Services;

use App\Helpers\Language;
use App\Cache\EventCacheKey;
use App\DTO\EventLogData;
use App\Enums\EventPlatform;
use App\Enums\EventType;
use App\Models\Event;
use App\Models\MovieTimecode;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Pagination\LengthAwarePaginator;

class EventService
{
    /**
     * Store a new event.
     *
     * @param string $deviceToken
     * @param EventType $type
     * @param EventPlatform $platform
     * @param int|string $value
     */
    public function store(string $deviceToken, EventType $type, EventPlatform $platform, int|string|null $value): void
    {
        // Check cache to prevent duplicate events
        $cacheKey = EventCacheKey::store($deviceToken, $type, $value);
        if (Cache::has($cacheKey)) return;

        $now = Carbon::now();
        // Insert the event into the database
        Event::insert([
            'device_token' => $deviceToken,
            'type' => $type->value,
            'platform' => $platform,
            'value' => $value,
            'created_at' => $now,
            'updated_at' => $now
        ]);

        // Cache the event to prevent duplicates
        Cache::put($cacheKey, true, Carbon::now()->addMinutes(10));

        // Additional actions based on event type
        match ($type) {
            EventType::TIMECODE_USED => MovieTimecode::find((int)$value)?->increment('used_count'),
            default => null,
        };
    }


    /**
     * Get a list of recent events
     *
     * @param int $page
     * @param string|null $langCode
     * @param EventType|null $type
     * @param EventPlatform|null $platform
     * @param string|null $query Part of the movie title or the beginning of the device token
     * @return LengthAwarePaginator
     */
    public function getLatestPaginated(
        int $page = 1,
        ?string $langCode = null,
        ?EventType $type = null,
        ?EventPlatform $platform = null,
        ?string $query = null,
    ): LengthAwarePaginator {
        $langCode ??= Language::default();

        return $this->filtered($platform, $query)
            ->when($type, fn(Builder $q) => $q->type($type))
            ->with([
                'movie.translations' => fn($q) => $q->whereIn('lang_code', Language::withFallback($langCode)),
                // The log also shows the movies of timecodes deleted later
                'timecode' => fn($q) => $q->withTrashed(),
                'timecode.movie.translations' => fn($q) => $q->whereIn('lang_code', Language::withFallback($langCode)),
            ])
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate(20, ['*'], 'page', $page)
            ->through(fn(Event $event) => EventLogData::fromModel($event, $langCode));
    }

    /**
     * Get the number of events of each type and of unique devices by day, from the oldest day to today.
     *
     * @param string $timezone Time zone in which the days are counted
     * @param int $days
     * @param EventPlatform|null $platform
     * @param string|null $query Part of the movie title or the beginning of the device token
     * @return array<int, array{date: string, events: array<string, int>, devices: int}>
     */
    public function getDailyStatistics(
        string $timezone,
        int $days = 14,
        ?EventPlatform $platform = null,
        ?string $query = null,
    ): array {
        $from = Carbon::now($timezone)->startOfDay()->subDays($days - 1);

        $starts = array_map(
            fn(int $offset) => $from->copy()->addDays($offset)->utc()->toDateTimeString(),
            range(0, $days - 1)
        );

        $events = $this->filtered($platform, $query)
            ->toBase()
            ->where('created_at', '>=', $starts[0])
            ->selectRaw('width_bucket(created_at, ?::timestamp[]) - 1 AS day', ['{"' . implode('","', $starts) . '"}'])
            ->addSelect('type', 'device_token');

        $counts = DB::query()->fromSub($events, 'e')
            ->selectRaw('day, type, COUNT(*) AS total')
            ->groupBy('day', 'type')
            ->get()
            ->groupBy('day');

        $devices = DB::query()->fromSub($events, 'e')
            ->selectRaw('day, COUNT(DISTINCT device_token) AS total')
            ->groupBy('day')
            ->pluck('total', 'day');

        return array_map(function (int $offset) use ($from, $counts, $devices) {
            $totals = $counts->get($offset)?->pluck('total', 'type');

            return [
                'date' => $from->copy()->addDays($offset)->toDateString(),
                'events' => array_map(
                    fn(EventType $type) => (int) ($totals[$type->value] ?? 0),
                    array_column(EventType::cases(), null, 'value')
                ),
                'devices' => (int) ($devices[$offset] ?? 0),
            ];
        }, range(0, $days - 1));
    }

    /**
     * Events by platform and search query.
     */
    private function filtered(?EventPlatform $platform, ?string $query): Builder
    {
        return Event::query()
            ->when($platform, fn(Builder $q) => $q->where('platform', $platform->value))
            ->when($query, function (Builder $q) use ($query) {
                $query = addcslashes($query, '%_\\');
                $movieIds = DB::table('movie_translations')->where('title', 'ILIKE', "%{$query}%");

                $q->where(fn(Builder $or) => $or
                    ->where('device_token', 'ILIKE', "{$query}%")
                    // The value is a string with the ID of the movie or timecode, depending on the type
                    ->orWhere(fn(Builder $q) => $q
                        ->type(EventType::CHECK_MOVIE)
                        ->whereIn('value', $movieIds->clone()->selectRaw('movie_id::text')))
                    ->orWhere(fn(Builder $q) => $q
                        ->type(EventType::TIMECODE_USED)
                        ->whereIn('value', DB::table('movie_tcs')
                            ->selectRaw('id::text')
                            ->whereIn('movie_id', $movieIds->clone()->select('movie_id')))));
            });
    }
}
