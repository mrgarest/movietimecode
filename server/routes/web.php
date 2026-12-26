<?php

use App\Http\Controllers\MovieController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\HomeController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::controller(AuthController::class)->group(function () {
    Route::get('/login', 'login')->name('login');
    Route::post('/login', 'loginWithPermissions')->name('login.permissions');
    // TODO(remove-legacy-extension-auth): the login of the old versions of the extension, before the OAuth login
    Route::get('/login/extension', 'extension');
    Route::get('/auth/callback', 'callback');
    Route::get('/logout', 'logout');
});

// Public routes
Route::get('/', [HomeController::class, 'index']);
Route::get('/faq', fn() => Inertia::render('faq'));
Route::get('/privacy', fn() => Inertia::render('privacy'));
Route::get('/timecodes', [MovieController::class, 'withTimecodes']);
// The old address of the list, the filters are kept
Route::get('/movies/timecodes', fn(Request $request) => redirect(
    '/timecodes' . ($request->getQueryString() ? '?' . $request->getQueryString() : ''),
    301
));
Route::get('/movies/{slug}', [MovieController::class, 'detail'])->where('slug', '[a-z0-9-]+');
Route::get('/tv/{slug}', [MovieController::class, 'detail'])->where('slug', '[a-z0-9-]+');

// Dashboard routes (protected)
Route::prefix('dashboard')->middleware(['auth'])->group(function () {
    Route::get('/', fn() => Inertia::render('dashboard/index'));
    Route::get('/timecodes', fn() => Inertia::render('dashboard/timecode'));
    Route::get('/movies/sanctions', fn() => Inertia::render('dashboard/movies/sanctions/index'));
    Route::get('/movies/sanctions/add', fn() => Inertia::render('dashboard/movies/sanctions/add'));
    Route::get('/users', fn() => Inertia::render('dashboard/users'));
    Route::get('/events', fn() => Inertia::render('dashboard/events'));
});
