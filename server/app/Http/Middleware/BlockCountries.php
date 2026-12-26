<?php

namespace App\Http\Middleware;

use App\Exceptions\ApiException;
use Closure;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

/**
 * Blocks the visitors from the countries of config/blocking.php.
 */
class BlockCountries
{
    public function handle(Request $request, Closure $next): Response
    {
        $country = strtoupper((string) $request->header('CF-IPCountry'));

        if (!in_array($country, config('blocking.countries'), true)) return $next($request);

        if ($request->is('api/*', 'oauth/token', 'oauth/device/code') || $request->expectsJson()) throw ApiException::countryBlocked();

        return Inertia::render('blocked')
            ->toResponse($request)
            ->setStatusCode(Response::HTTP_FORBIDDEN);
    }
}
