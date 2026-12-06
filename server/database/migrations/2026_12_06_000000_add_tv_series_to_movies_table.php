<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('movies', function (Blueprint $table) {
            $table->string('type', 10)->default('movie')->after('slug');
            $table->date('end_date')->nullable()->after('release_date');
            $table->unsignedSmallInteger('seasons_count')->nullable()->after('end_date');

            // TMDB IDs of movies and TV series are different sequences
            $table->dropUnique(['tmdb_id']);
            $table->unique(['type', 'tmdb_id']);
        });

        Schema::table('movie_tcs', function (Blueprint $table) {
            // Timecodes of TV series are added for a specific episode
            $table->unsignedSmallInteger('season')->nullable()->after('movie_id');
            $table->unsignedSmallInteger('episode')->nullable()->after('season');

            $table->index(['movie_id', 'season', 'episode']);
        });
    }

    public function down(): void
    {
        Schema::table('movie_tcs', function (Blueprint $table) {
            $table->dropIndex(['movie_id', 'season', 'episode']);
            $table->dropColumn(['season', 'episode']);
        });

        Schema::table('movies', function (Blueprint $table) {
            $table->dropUnique(['type', 'tmdb_id']);
            $table->unique(['tmdb_id']);
            $table->dropColumn(['type', 'end_date', 'seasons_count']);
        });
    }
};
