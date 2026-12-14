<?php

namespace App\Http\Controllers;

use App\Services\AuthService;
use Cookie;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Redirect;

class AuthController extends Controller
{
    public function __construct(
        protected AuthService $authService
    ) {}

    /**
     * Log out the user by revoking the token, clearing the session and cookies.
     * @param Request $request
     * @return RedirectResponse
     */
    public function logout(Request $request): RedirectResponse
    {
        $user = $request->user();

        if ($user) {
            if ($user->token()) {
                $user->token()->revoke();
            }

            Auth::guard('web')->logout();
        }

        // Clear the session and log out the user
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        // Clear cookies
        // TODO(remove-uat-cookie): the old long-lived token of the site, see bootstrap/app.php
        Cookie::queue(Cookie::forget('uat'));
        Cookie::queue(Cookie::forget('us'));

        return Redirect::to('/');
    }

    /**
     * Login of the old versions of the extension via Twitch.
     *
     * @deprecated The login of the old versions of the extension, before the OAuth login: the new login is /login.
     * TODO(remove-legacy-extension-auth): delete when the versions before the OAuth login are no longer installed.
     */
    public function extension()
    {
        return $this->authService->login(AuthService::TARGET_EXTENSION);
    }

    /**
     * Login via Twitch, the same for the site and the extension.
     */
    public function login(Request $request)
    {
        $redirect = $request->query('redirect');
        if (is_string($redirect) && str_starts_with($redirect, '/') && !str_starts_with($redirect, '//') && !str_contains($redirect, '\\')) {
            session(['auth_redirect' => $redirect]);
        } else {
            session()->forget('auth_redirect');
        }

        return $this->authService->login(AuthService::TARGET_SERVER);
    }

    public function callback()
    {
        $data = $this->authService->callback();

        // TODO(remove-legacy-extension-auth): the check of the target goes away with the login of the old versions of the extension
        if ($data->target === AuthService::TARGET_SERVER && $data->success) {
            // Without a page to return to: the dashboard is only for admins, the others go to the home page
            $default = Auth::user()?->isAdmin() ? '/dashboard' : '/';
            return Redirect::to(session()->pull('auth_redirect', $default));
        }
        return view('auth', ['jsonPageData' => $data->toArray()]);
    }
}
