<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Login of the extension (/oauth/authorize?prompt=login): the user goes through Twitch, but stays logged in on the site.
 */
class PromptExtensionLogin
{
    /** The key of Passport (AuthorizationController): the login is done, the authorization goes on. */
    private const SESSION_KEY = 'promptedForLogin';

    /**
     * Tells that the login of the extension has been done and the authorization can go on.
     */
    public static function complete(): void
    {
        session([self::SESSION_KEY => true]);
    }

    public function handle(Request $request, Closure $next): Response
    {
        if (
            $request->routeIs('passport.authorizations.authorize')
            && in_array('login', explode(' ', $request->string('prompt')->value()), true)
            && !$request->session()->get(self::SESSION_KEY, false)
        ) {
            return redirect()->route('login', ['redirect' => $request->getRequestUri()]);
        }

        return $next($request);
    }
}
