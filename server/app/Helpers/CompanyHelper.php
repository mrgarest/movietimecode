<?php

namespace App\Helpers;

class CompanyHelper
{
    /**
     * Replacement dictionary (search words => reference name), the first match wins.
     * The words match anywhere in the name; with "^" only at its start.
     */
    private const MAPPING = [
        'twentieth century fox' => '20th Century Fox',
        '20th century fox' => '20th Century Fox',
        'universal pictures' => 'Universal Pictures',
        'universal studios' => 'Universal Pictures',
        'warner' => 'Warner Bros.',
        'paramount+' => 'Paramount+',
        'paramount plus' => 'Paramount+',
        'paramount' => 'Paramount',
        'disney+' => 'Disney+',
        'disney plus' => 'Disney+',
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
        '^sky' => 'Sky',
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
            $start = str_starts_with($search, '^') ? '^' : '(?<![\p{L}\d])';
            $words = preg_quote(ltrim($search, '^'), '/');
            if (preg_match('/' . $start . $words . '(?![\p{L}\d])/iu', $name)) return $replacement;
        }

        return $name;
    }
}
