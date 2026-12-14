<?php

namespace App\Providers;

use App\Enums\TokenScope;
use App\Exceptions\ApiException;
use App\Helpers\RequestManager;
use App\Models\Passport\Client;
use Carbon\CarbonInterval;
use Illuminate\Http\Request;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Laravel\Passport\Passport;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        RateLimiter::for('api', function (Request $request) {
            return Limit::perMinute(60)->by(RequestManager::getIp($request))->response(function (Request $request, array $headers) {
                throw ApiException::tooManyRequests();
            });
        });

        Passport::tokensExpireIn(CarbonInterval::hour());
        Passport::refreshTokensExpireIn(CarbonInterval::months(3));
        Passport::useClientModel(Client::class);
        Passport::authorizationView('oauth.authorize');

        // The descriptions are shown on the consent page of the login (translated in lang/*.json)
        Passport::tokensCan(TokenScope::descriptions());
    }
}
