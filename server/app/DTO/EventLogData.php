<?php

namespace App\DTO;

use App\Helpers\Language;
use App\Enums\EventPlatform;
use App\Enums\EventType;
use App\Models\Event;
use Carbon\Carbon;

readonly class EventLogData
{
    public function __construct(
        public int $id,
        public EventType $type,
        public Carbon $createdAt,
        public string $deviceToken,
        public int|string|null $value = null,
        public ?string $description = null,
        public ?int $year = null,
        public ?string $path = null,
        public ?EventPlatform $platform = null
    ) {}

    public static function fromModel(Event $event, string $langCode): self
    {
        $movie = match ($event->type) {
            EventType::CHECK_MOVIE => $event->movie,
            EventType::TIMECODE_USED => $event->timecode?->movie,
            EventType::INSTALLED => null,
        };

        return new self(
            id: $event->id,
            type: $event->type,
            platform: $event->platform,
            deviceToken: $event->device_token,
            value: $movie?->id,
            description: self::resolveMovieTitle($movie?->translations, $langCode),
            year: $movie?->release_date?->year,
            path: $movie?->slug ? $movie->path() : null,
            createdAt: $event->created_at,
        );
    }

    private static function resolveMovieTitle($translations, string $langCode): ?string
    {
        if (!$translations) {
            return null;
        }

        return $translations->firstWhere('lang_code', $langCode)?->title ?? $translations->firstWhere('lang_code', Language::fallback())?->title;
    }
}
