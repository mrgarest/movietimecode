<?php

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
        Schema::table('movie_sanctions', function (Blueprint $table) {
            $table->index(['movie_id', 'approved_at']);
            $table->dropIndex(['movie_id', 'approved_at', 'type']);
            $table->dropColumn('type');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('movie_sanctions', function (Blueprint $table) {
            $table->unsignedSmallInteger('type')->nullable()->after('username');
            $table->index(['movie_id', 'approved_at', 'type']);
            $table->dropIndex(['movie_id', 'approved_at']);
        });
    }
};
