<?php

use App\Models\Movie;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('tv_seasons', function (Blueprint $table) {
            $table->foreignIdFor(Movie::class)->constrained()->cascadeOnDelete();
            $table->unsignedSmallInteger('season');
            $table->unsignedSmallInteger('episode_count');
            $table->date('release_date')->nullable();

            $table->primary(['movie_id', 'season']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('tv_seasons');
    }
};
