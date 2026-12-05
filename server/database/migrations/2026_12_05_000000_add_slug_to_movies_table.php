<?php

use App\Helpers\MovieHelper;
use Carbon\Carbon;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('movies', function (Blueprint $table) {
            $table->string('slug', 100)->nullable()->unique()->after('storage_id');
        });

        // Slugs for existing movies: the English title (or the original one) with the release year.
        $used = [];

        DB::table('movies')
            ->select(['id', 'lang_code', 'release_date'])
            ->orderBy('id')
            ->chunkById(500, function ($movies) use (&$used) {
                $titles = DB::table('movie_translations')
                    ->select(['movie_id', 'lang_code', 'title'])
                    ->whereIn('movie_id', $movies->pluck('id'))
                    ->whereNotNull('title')
                    ->get()
                    ->groupBy('movie_id');

                $values = [];
                $bindings = [];

                foreach ($movies as $movie) {
                    $translations = $titles->get($movie->id, collect());
                    $title = $translations->firstWhere('lang_code', 'en')?->title
                        ?? $translations->firstWhere('lang_code', $movie->lang_code)?->title
                        ?? $translations->first()?->title;

                    $base = MovieHelper::slugBase($title, $movie->release_date ? Carbon::parse($movie->release_date)->year : null);

                    // For a duplicate, a random suffix of 4 characters is added
                    $slug = $base;
                    while (isset($used[$slug])) $slug = MovieHelper::slugWithSuffix($base);
                    $used[$slug] = true;

                    $values[] = '(?::bigint, ?::varchar)';
                    array_push($bindings, $movie->id, $slug);
                }

                // One query per chunk
                DB::update(
                    'UPDATE movies SET slug = v.slug FROM (VALUES ' . implode(', ', $values) . ') AS v(id, slug) WHERE movies.id = v.id',
                    $bindings
                );
            });

        Schema::table('movies', function (Blueprint $table) {
            $table->string('slug', 100)->nullable(false)->change();
        });
    }

    public function down(): void
    {
        Schema::table('movies', function (Blueprint $table) {
            $table->dropUnique(['slug']);
            $table->dropColumn('slug');
        });
    }
};
