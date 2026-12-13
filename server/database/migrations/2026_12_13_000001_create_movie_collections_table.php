<?php

use App\Models\MovieCollection;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('movie_collections', function (Blueprint $table) {
            $table->id()->from(1000);
            $table->unsignedBigInteger('tmdb_id')->unique()->nullable();
            $table->string('backdrop_path', 2083)->nullable();
            $table->timestamp('checked_at')->nullable();
            $table->timestamps();
        });

        Schema::table('movies', function (Blueprint $table) {
            $table->foreignIdFor(MovieCollection::class, 'collection_id')->nullable()->after('tmdb_id')->index()->constrained('movie_collections')->nullOnDelete();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('movies', function (Blueprint $table) {
            $table->dropConstrainedForeignId('collection_id');
        });

        Schema::dropIfExists('movie_collections');
    }
};
