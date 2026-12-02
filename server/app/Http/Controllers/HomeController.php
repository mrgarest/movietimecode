<?php

namespace App\Http\Controllers;

use App\Http\Resources\Movie\MovieCardResource;
use App\Services\MovieService;
use Inertia\Inertia;

class HomeController extends Controller
{
    /**
     * Home page with the latest checked movies and movies with timecodes.
     */
    public function index(MovieService $movieService)
    {
        return Inertia::render('index', [
            'latestChecked' => MovieCardResource::collection($movieService->latestChecked(limit: 15))->resolve(),
            'latestTimecodes' => MovieCardResource::collection($movieService->latestWithTimecodes(limit: 10)['items'])->resolve(),
        ]);
    }
}
