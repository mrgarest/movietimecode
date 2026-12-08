<?php

use App\Enums\RoleId;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\EventController;
use App\Http\Controllers\Api\MovieController;
use App\Http\Controllers\Api\MovieSanctionController;
use App\Http\Controllers\Api\TimecodeController;
use App\Http\Controllers\Api\TwitchController;
use App\Http\Controllers\Api\UserController;
use Illuminate\Support\Facades\Route;
use Laravel\Passport\Http\Middleware\CheckToken;
use Laravel\Passport\Http\Middleware\CheckTokenForAnyScope;

Route::prefix('dashboard')
    ->middleware(['throttle:api', 'auth:api', 'not_deactivated', CheckToken::using('server'), 'check_role:' . RoleId::ADMIN->value])
    ->group(function () {
        Route::controller(DashboardController::class)->group(function () {
            Route::get('/statistics', 'statistics');
            Route::get('/timecodes', 'timecodes');
        });

        Route::prefix('/movies/sanctions')->controller(MovieSanctionController::class)->group(function () {
            Route::get('/', 'list');
            Route::prefix('{id}')->group(function () {
                Route::post('/', 'approve');
                Route::delete('/', 'delete');
            });
        });

        Route::prefix('/users')->controller(UserController::class)->group(function () {
            Route::get('/', 'users');
        });

        Route::get('/events', [EventController::class, 'eventLog']);
    });


Route::prefix('movies')->middleware('throttle:api')->controller(MovieController::class)->group(function () {
    Route::get('/timecodes', 'withTimecodes');
});

// Routes that are the same in API v2 and v3
$commonRoutes = function () {
    Route::post('/auth/extension', [AuthController::class, 'extension']);

    Route::prefix('user')
        ->middleware(['auth:api', 'not_deactivated', CheckToken::using('server')])
        ->controller(UserController::class)
        ->group(function () {
            Route::get('/', 'me');
        });

    Route::prefix('user')
        ->middleware(['auth:api', 'not_deactivated', CheckToken::using('extension')])
        ->controller(TimecodeController::class)
        ->group(function () {
            Route::get('/timecodes', 'userTimecodes');
        });

    Route::prefix('twitch')
        ->middleware(['auth:api', 'not_deactivated', CheckToken::using('extension')])
        ->controller(TwitchController::class)
        ->group(function () {
            // TODO(remove-twitch-query-tokens): GET with the token in the query is for extension versions up to 5.2.0.
            Route::get('/stream/status', 'streamStatus');
            Route::post('/stream/status', 'streamStatus');
            Route::post('/token', 'token');
            Route::post('/content-classification', 'contentClassification');
        });

    Route::prefix('movies')->group(function () {
        Route::post('/sanctions', [MovieSanctionController::class, 'report']);

        Route::get('/{movieId}/timecodes/authors', [TimecodeController::class, 'authors']);
        Route::get('/{movieId}/timecodes/episodes', [TimecodeController::class, 'episodes']);
    });

    Route::prefix('timecodes/{timecodeId}')->controller(TimecodeController::class)->group(function () {
        Route::get('/', 'timecodes');
        Route::middleware(['auth:api', 'not_deactivated'])->group(function () {
            Route::prefix('editor')->middleware([CheckToken::using('extension')])->group(function () {
                Route::get('/', 'editor');
                Route::post('/', 'edit');
                Route::get('/episodes', 'editorEpisodes');
            });
            Route::middleware([CheckTokenForAnyScope::using('extension', 'server')])->delete('/', 'delete');
        });
    });

    Route::post('/events', [EventController::class, 'store']);
};

// API v2: for old versions of the extension
Route::prefix('v2')->middleware('throttle:api')->group(function () use ($commonRoutes) {
    $commonRoutes();

    Route::prefix('movies')->group(function () {
        Route::get('/search', [MovieController::class, 'searchLegacy']);
        Route::get('/timecodes/search', [MovieController::class, 'searchTimecodesLegacy']);

        Route::prefix('{tmdbId}')->group(function () {
            Route::controller(MovieController::class)->group(function () {
                Route::get('/', 'details');
                Route::post('/import', 'import');
                Route::get('/check', 'checkByTmdb');
            });

            Route::middleware(['auth:api', 'not_deactivated', CheckToken::using('extension')])
                ->post('/timecodes/editor/new', [TimecodeController::class, 'newByTmdb']);
        });
    });
});

Route::prefix('v3')->middleware('throttle:api')->group(function () use ($commonRoutes) {
    $commonRoutes();

    Route::prefix('movies')->group(function () {
        Route::get('/search', [MovieController::class, 'search']);
        Route::get('/timecodes/search', [MovieController::class, 'searchTimecodes']);
        Route::post('/tmdb/{tmdbId}/import', [MovieController::class, 'import']);

        Route::prefix('{movieId}')->group(function () {
            Route::get('/check', [MovieController::class, 'check']);
            Route::get('/seasons', [MovieController::class, 'seasons']);
            Route::middleware(['auth:api', 'not_deactivated', CheckToken::using('extension')])->group(function () {
                Route::get('/timecodes/my', [TimecodeController::class, 'userMovieTimecodes']);
                Route::post('/timecodes/editor/new', [TimecodeController::class, 'new']);
            });
        });
    });
});
