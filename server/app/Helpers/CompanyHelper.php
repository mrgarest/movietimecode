<?php

namespace App\Helpers;

class CompanyHelper
{
    /**
     * Replacement dictionary (search words => reference name), the first match wins.
     */
    private const MAPPING = [
        'twentieth century fox' => '20th Century Fox',
        '20th century fox' => '20th Century Fox',
        'universal pictures' => 'Universal Pictures',
        'universal studios' => 'Universal Pictures',
        'warner' => 'Warner Bros.',
        'paramount' => 'Paramount',
        'disney' => 'Disney',
        'sony pictures' => 'Sony Pictures',
        'columbia tristar' => 'Columbia TriStar',
        'home box office' => 'HBO',
        'hbo' => 'HBO',
        'american broadcasting company' => 'ABC',
        'studio distribution services' => 'SDS',
        'apple tv' => 'Apple TV',
        'fox network' => 'FOX',
        'canal fox' => 'FOX',
    ];

    /**
     * One name for one company, whether it comes from IMDB or TMDB:
     * "Home Box Office (HBO)" and "HBO Films" -> "HBO", "Warner Bros. Pictures" -> "Warner Bros.".
     */
    public static function normalizeName(string $name): string
    {
        // Decode entities, remove non-breaking spaces (\xA0) and extra spaces
        $name = html_entity_decode($name, ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $name = trim(preg_replace('/\s+/u', ' ', $name));

        // Whole words only: "hbo" is not in "Mehboob Productions"
        foreach (self::MAPPING as $search => $replacement) {
            if (preg_match('/(?<![\p{L}\d])' . preg_quote($search, '/') . '(?![\p{L}\d])/iu', $name)) return $replacement;
        }

        return $name;
    }
}
