<?php

namespace App\Notifications;

use Carbon\Carbon;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Notification;
use NotificationChannels\Telegram\Enums\ParseMode;
use NotificationChannels\Telegram\TelegramMessage;

class SanctionReportedNotifi extends Notification
{
    use Queueable;

    /**
     * @param string $username Who was sanctioned
     * @param string|null $reporter Who reported it, null for a guest
     */
    public function __construct(
        public string $movieTitle,
        public string $movieUrl,
        public ?int $movieYear,
        public string $username,
        public ?string $reporter,
        public string $moderationUrl,
        public Carbon $createdAt,
    ) {}

    /**
     * Get the notification's delivery channels.
     *
     * @return array<int, string>
     */
    public function via(object $notifiable): array
    {
        return ['telegram'];
    }

    public function toTelegram(object $notifiable): TelegramMessage
    {
        return TelegramMessage::create()
            ->parseMode(ParseMode::HTML)
            ->line('⚠️ <b>Нове повідомлення про санкцію</b>')
            ->line('Фільм: <a href="' . e($this->movieUrl) . '">' . e($this->movieTitle) . '</a>' . ($this->movieYear ? " ({$this->movieYear})" : ''))
            ->line('На кого накладено: ' . e($this->username))
            ->line('Повідомив: ' . ($this->reporter !== null ? e($this->reporter) : 'гість'))
            ->line('Дата повідомлення: ' . $this->createdAt->format('Y-m-d H:i:s') . ' UTC')
            ->line('<a href="' . e($this->moderationUrl) . '">Перейти до модерації</a>');
    }
}
