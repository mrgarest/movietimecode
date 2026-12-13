<?php

namespace App\DTO\Movie;

use App\Enums\MovieRecommendation;
use Illuminate\Support\Facades\Lang;

class MovieCheckRecommendationData
{
    public function __construct(
        public string $color,
        public string $message,
    ) {}

    /**
     * Risk level: 0 no risk (green), 1 risky (yellow), 2 high risk (red).
     */
    public function riskLevel(): int
    {
        return MovieRecommendation::from($this->color)->level();
    }

    /**
     * @param bool $isTv The text for TV series is used if there is one (key with the "Tv" suffix)
     */
    public static function fromLang(string $color, string $key, string $langCode, bool $isTv = false): self
    {
        $langKey = 'checkRecommendation' . $key;
        if ($isTv && Lang::has($langKey . 'Tv', $langCode)) $langKey .= 'Tv';

        return new self(
            color: $color,
            message: Lang::get($langKey, [], $langCode),
        );
    }
}
