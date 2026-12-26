<?php

use App\Enums\RoleId;
use App\Enums\TokenScope;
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
    ->middleware(['throttle:api', 'auth:api', 'not_deactivated', 'site_only', 'check_role:' . RoleId::ADMIN->value])
    ->group(function () {
        Route::controller(DashboardController::class)->group(function () {
            Route::get('/statistics', 'statistics');
            Route::get('/timecodes', 'timecodes');
            Route::get('/movies/popular', 'popularMovies');
        });

        Route::prefix('/movies/sanctions')->controller(MovieSanctionController::class)->group(function () {
            Route::get('/', 'list');
            Route::prefix('/studios')->group(function () {
                Route::get('/', 'studios');
                Route::get('/{id}/movies', 'studioMovies')->whereNumber('id');
            });
            Route::prefix('{id}')->group(function () {
                Route::post('/', 'approve');
                Route::delete('/', 'delete');
            });
        });

        Route::get('/users', [UserController::class, 'users']);

        Route::prefix('/events')->controller(EventController::class)->group(function () {
            Route::get('/', 'eventLog');
            Route::get('/statistics', 'statistics');
        });
    });


Route::get('/movies/timecodes', [MovieController::class, 'withTimecodes'])->middleware('throttle:api');

// Routes that are the same in API v2 and v3
$commonRoutes = function () {
    // TODO(remove-legacy-extension-auth): the login of the old versions of the extension, before the OAuth login
    Route::post('/auth/extension', [AuthController::class, 'extension']);

    // TODO(remove-legacy-extension-auth): TokenScope::EXTENSION here and below is the scope of the tokens of the old versions of the extension
    Route::prefix('user')
        ->middleware(['auth:api', 'not_deactivated', CheckTokenForAnyScope::using(TokenScope::USER_READ->value, TokenScope::EXTENSION->value)])
        ->controller(UserController::class)
        ->group(function () {
            Route::get('/', 'me');
        });

    Route::prefix('user')
        ->middleware(['auth:api', 'not_deactivated', CheckTokenForAnyScope::using(TokenScope::TIMECODES_READ->value, TokenScope::EXTENSION->value)])
        ->controller(TimecodeController::class)
        ->group(function () {
            Route::get('/timecodes', 'userTimecodes');
        });

    Route::prefix('movies')->group(function () {
        Route::post('/sanctions', [MovieSanctionController::class, 'report']);

        Route::get('/{movieId}/timecodes/authors', [TimecodeController::class, 'authors']);
        Route::get('/{movieId}/timecodes/episodes', [TimecodeController::class, 'episodes']);
    });

    Route::prefix('timecodes/{timecodeId}')->controller(TimecodeController::class)->group(function () {
        Route::get('/', 'timecodes');
        Route::middleware(['auth:api', 'not_deactivated'])->group(function () {
            Route::prefix('editor')->group(function () {
                Route::middleware([CheckTokenForAnyScope::using(TokenScope::TIMECODES_READ->value, TokenScope::EXTENSION->value)])->group(function () {
                    Route::get('/', 'editor');
                    Route::get('/episodes', 'editorEpisodes');
                });
                Route::middleware([CheckTokenForAnyScope::using(TokenScope::TIMECODES_WRITE->value, TokenScope::EXTENSION->value)])->post('/', 'edit');
            });
            Route::middleware([CheckTokenForAnyScope::using(TokenScope::TIMECODES_WRITE->value, TokenScope::EXTENSION->value)])->delete('/', 'delete');
        });
    });

    Route::post('/events', [EventController::class, 'store']);
};

// API v2: for old versions of the extension
Route::prefix('v2')->middleware('throttle:api')->group(function () use ($commonRoutes) {
    $commonRoutes();

    // TODO(remove-legacy-extension-auth): the old versions of the extension keep the Twitch tokens of the user and send them in the requests
    Route::prefix('twitch')
        ->middleware(['auth:api', 'not_deactivated', CheckToken::using(TokenScope::EXTENSION->value)])
        ->controller(TwitchController::class)
        ->group(function () {
            // TODO(remove-twitch-query-tokens): GET with the token in the query is for extension versions up to 5.2.0.
            Route::get('/stream/status', 'streamStatus');
            Route::post('/stream/status', 'streamStatus');
            Route::post('/token', 'refreshToken');
            Route::post('/content-classification', 'contentClassification');
        });

    Route::prefix('movies')->group(function () {
        Route::get('/search', [MovieController::class, 'searchLegacy']);
        Route::get('/timecodes/search', [MovieController::class, 'searchTimecodesLegacy']);

        Route::prefix('{tmdbId}')->group(function () {
            Route::controller(MovieController::class)->group(function () {
                Route::get('/', 'details');
                Route::post('/import', 'import');
                Route::get('/check', 'checkByTmdb');
            });

            Route::middleware(['auth:api', 'not_deactivated', CheckToken::using(TokenScope::EXTENSION->value)])
                ->post('/timecodes/editor/new', [TimecodeController::class, 'newByTmdb']);
        });
    });
});

Route::prefix('v3')->middleware('throttle:api')->group(function () use ($commonRoutes) {
    $commonRoutes();

    Route::prefix('twitch')
        ->middleware(['auth:api', 'not_deactivated', CheckToken::using(TokenScope::TWITCH_MANAGE->value)])
        ->controller(TwitchController::class)
        ->group(function () {
            Route::get('/stream/status', 'streamStatus');
            Route::get('/token', 'token');
            Route::post('/content-classification', 'contentClassification');
        });

    Route::prefix('movies')->group(function () {
        Route::get('/search', [MovieController::class, 'search']);
        Route::get('/timecodes/search', [MovieController::class, 'searchTimecodes']);
        Route::post('/tmdb/{tmdbId}/import', [MovieController::class, 'import']);

        Route::prefix('{movieId}')->group(function () {
            Route::get('/check', [MovieController::class, 'check']);
            Route::get('/seasons', [MovieController::class, 'seasons']);
            Route::middleware(['auth:api', 'not_deactivated'])->group(function () {
                Route::middleware([CheckToken::using(TokenScope::TIMECODES_READ->value)])->get('/timecodes/my', [TimecodeController::class, 'userMovieTimecodes']);
                Route::middleware([CheckToken::using(TokenScope::TIMECODES_WRITE->value)])->post('/timecodes/editor/new', [TimecodeController::class, 'new']);
            });
        });
    });
});
