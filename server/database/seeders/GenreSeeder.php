<?php

namespace Database\Seeders;

use App\Services\GenreService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class GenreSeeder extends Seeder
{
    /**
     * TMDB movie genres: slug (from the English name) => [lang_code => name]
     */
    private const GENRES = [
        'action'          => ['en' => 'Action',          'uk' => 'Бойовик'],
        'adventure'       => ['en' => 'Adventure',       'uk' => 'Пригоди'],
        'animation'       => ['en' => 'Animation',       'uk' => 'Мультфільм'],
        'comedy'          => ['en' => 'Comedy',          'uk' => 'Комедія'],
        'crime'           => ['en' => 'Crime',           'uk' => 'Кримінал'],
        'documentary'     => ['en' => 'Documentary',     'uk' => 'Документальний'],
        'drama'           => ['en' => 'Drama',           'uk' => 'Драма'],
        'family'          => ['en' => 'Family',          'uk' => 'Сімейний'],
        'fantasy'         => ['en' => 'Fantasy',         'uk' => 'Фентезі'],
        'history'         => ['en' => 'History',         'uk' => 'Історичний'],
        'horror'          => ['en' => 'Horror',          'uk' => 'Жахи'],
        'music'           => ['en' => 'Music',           'uk' => 'Музика'],
        'mystery'         => ['en' => 'Mystery',         'uk' => 'Детектив'],
        'romance'         => ['en' => 'Romance',         'uk' => 'Мелодрама'],
        'science-fiction' => ['en' => 'Science Fiction', 'uk' => 'Фантастика'],
        'tv-movie'        => ['en' => 'TV Movie',        'uk' => 'Телефільм'],
        'thriller'        => ['en' => 'Thriller',        'uk' => 'Трилер'],
        'war'             => ['en' => 'War',             'uk' => 'Військовий'],
        'western'         => ['en' => 'Western',         'uk' => 'Вестерн'],

        // TMDB TV series genres (the combined ones are split, see GenreService::TMDB_COMBINED)
        'kids'            => ['en' => 'Kids',            'uk' => 'Дитячий'],
        'news'            => ['en' => 'News',            'uk' => 'Новини'],
        'politics'        => ['en' => 'Politics',        'uk' => 'Політика'],
        'reality'         => ['en' => 'Reality',         'uk' => 'Реаліті-шоу'],
        'soap'            => ['en' => 'Soap',            'uk' => 'Мильна опера'],
        'talk'            => ['en' => 'Talk',            'uk' => 'Ток-шоу'],
    ];

    /**
     * Seed TMDB movie and TV series genres with translations. Safe to run repeatedly:
     * existing genres and translations are not duplicated.
     */
    public function run(): void
    {
        $now = Carbon::now();

        DB::table('genres')->insertOrIgnore(
            collect(self::GENRES)->keys()
                ->map(fn($slug) => ['slug' => $slug, 'created_at' => $now, 'updated_at' => $now])
                ->all()
        );

        $ids = DB::table('genres')->whereIn('slug', array_keys(self::GENRES))->pluck('id', 'slug');

        $translations = [];
        foreach (self::GENRES as $slug => $names) {
            foreach ($names as $langCode => $name) {
                $translations[] = [
                    'genre_id' => $ids[$slug],
                    'lang_code' => $langCode,
                    'name' => $name,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }
        }

        DB::table('genre_translations')->insertOrIgnore($translations);

        $this->splitCombinedGenres();
    }

    /**
     * Combined TMDB TV series genres ("sci-fi-fantasy" etc.) created on import before they were split:
     * their movies are moved to the split genres, the combined genres are deleted.
     */
    private function splitCombinedGenres(): void
    {
        foreach (GenreService::TMDB_COMBINED as $combinedName => $names) {
            $combinedId = DB::table('genres')->where('slug', Str::slug($combinedName))->value('id');
            if (!$combinedId) continue;

            $movieIds = DB::table('genre_movie')->where('genre_id', $combinedId)->pluck('movie_id');
            $genreIds = DB::table('genres')->whereIn('slug', array_map(fn($n) => Str::slug($n), $names))->pluck('id');

            DB::transaction(function () use ($combinedId, $movieIds, $genreIds) {
                foreach ($movieIds->chunk(500) as $chunk) {
                    $rows = [];
                    foreach ($chunk as $movieId) {
                        foreach ($genreIds as $genreId) $rows[] = ['genre_id' => $genreId, 'movie_id' => $movieId];
                    }
                    // Links that already exist are skipped
                    DB::table('genre_movie')->insertOrIgnore($rows);
                }

                // Translations and links of the combined genre are deleted by cascade
                DB::table('genres')->where('id', $combinedId)->delete();
            });
        }
    }
}
