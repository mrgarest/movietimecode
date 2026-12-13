<?php

namespace App\Enums;

enum MovieRecommendation: string
{
    case GREEN = 'green';
    case YELLOW = 'yellow';
    case RED = 'red';

    /**
     * Risk level: 0 no risk, 1 risky, 2 high risk.
     */
    public function level(): int
    {
        return match ($this) {
            self::GREEN => 0,
            self::YELLOW => 1,
            self::RED => 2,
        };
    }
}
