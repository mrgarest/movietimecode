<?php

namespace App\Http\Middleware;

use App\Exceptions\ApiException;
use Closure;
use Illuminate\Http\Request;
use Laravel\Passport\TransientToken;
use Symfony\Component\HttpFoundation\Response;

/**
 * Only the requests of the site (authenticated by the cookie of the session) are allowed.
 * The requests of the extension (authenticated by the Bearer token) are forbidden.
 */
class SiteOnly
{
    /**
     * Handle an incoming request.
     *
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (!$user) throw ApiException::accessTokenInvalid();

        if (!$user->token() instanceof TransientToken) throw ApiException::forbidden();

        return $next($request);
    }
}
