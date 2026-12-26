<?php

namespace App\Http\Controllers\Api;

use App\Helpers\Language;
use App\Http\Controllers\Controller;
use App\Http\Resources\SuccessResource;
use App\Http\Resources\Timecode\UserTimecodeResource;
use App\Models\Movie;
use App\Models\MovieSanction;
use App\Models\MovieTimecode;
use App\Models\User;
use App\Services\EventService;
use App\Services\TimecodeService;
use Carbon\Carbon;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    public function statistics()
    {
        $weekAgo = Carbon::now()->subWeek();
        $pendingSanctions = MovieSanction::whereNull('approved_at');

        return new SuccessResource([
            'movie_count' => Movie::count(),
            'movie_week_count' => Movie::where('created_at', '>=', $weekAgo)->count(),
            'timecode_count' => MovieTimecode::count(),
            'timecode_week_count' => MovieTimecode::where('created_at', '>=', $weekAgo)->count(),
            'user_count' => User::count(),
            'user_week_count' => User::where('created_at', '>=', $weekAgo)->count(),
            'pending_sanction_count' => $pendingSanctions->count(),
            'oldest_pending_sanction_at' => $pendingSanctions->oldest()->first()?->created_at?->timestamp,
        ]);
    }

    public function popularMovies(EventService $service)
    {
        return new SuccessResource([
            'movies' => $service->getPopularMovies(),
        ]);
    }

    public function timecodes(Request $request, TimecodeService $service)
    {
        $validated = $request->validate([
            'page' => 'nullable|numeric',
            'sort' => 'nullable|string',
        ]);

        return new SuccessResource([
            'timecodes' => UserTimecodeResource::collection($service->getLatestPaginated(
                page: $validated['page'] ?? 1,
                langCode: Language::default(),
                user: null,
                sortBy: $validated['sort'] ?? 'latest',
                canSeeTrashed: true
            )),
        ]);
    }
}
