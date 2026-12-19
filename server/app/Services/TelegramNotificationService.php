<?php

namespace App\Services;

use App\Models\Movie;
use App\Models\MovieSanction;
use App\Models\User;
use App\Notifications\AddedTimecodeNotifi;
use App\Notifications\SanctionReportedNotifi;
use Carbon\Carbon;
use Illuminate\Support\Facades\Notification;

class TelegramNotificationService
{
    private ?array $telegram = null;

    public function __construct()
    {
        $telegram = config('services.telegram-bot-api');
        if ($telegram['token'] && $telegram['chat_id']) $this->telegram = $telegram;
    }

    /**
     * Sending a notification about a new timecodes.
     *
     * @param User $user
     * @param Movie $movie
     * @param int $segments
     */
    public function newTimecodesAdded(User $user, Movie $movie, int $segments): void
    {
        if (!$this->telegram || !$this->telegram['sendAddedTimecode']) return;

        try {
            $movie->loadMissing('originalTranslation');

            Notification::route('telegram', $this->telegram['chat_id'])->notify(new AddedTimecodeNotifi(
                $user->id,
                $user->username,
                $movie->originalTranslation?->title ?? 'N/A',
                url($movie->path()),
                $movie->release_date?->year,
                $segments,
                Carbon::now()
            ));
        } catch (\Throwable $e) {
            report($e);
        }
    }

    /**
     * Sending a notification about a new sanction report.
     *
     * @param MovieSanction $sanction
     */
    public function sanctionReported(MovieSanction $sanction): void
    {
        if (!$this->telegram || !$this->telegram['sendSanctionReport']) return;

        try {
            $sanction->loadMissing(['movie.originalTranslation', 'user']);
            $movie = $sanction->movie;

            Notification::route('telegram', $this->telegram['chat_id'])->notify(new SanctionReportedNotifi(
                movieTitle: $movie->originalTranslation?->title ?? 'N/A',
                movieUrl: url($movie->path()),
                movieYear: $movie->release_date?->year,
                username: $sanction->username,
                reporter: $sanction->user?->username,
                moderationUrl: url('/dashboard/movies/sanctions'),
                createdAt: Carbon::now(),
            ));
        } catch (\Throwable $e) {
            report($e);
        }
    }
}
