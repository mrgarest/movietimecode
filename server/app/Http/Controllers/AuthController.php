<?php

namespace App\Http\Controllers;

use App\Enums\TwitchPermission;
use App\Http\Middleware\PromptExtensionLogin;
use App\Services\AuthService;
use Cookie;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Redirect;

class AuthController extends Controller
{
    // The permissions chosen at the last login of the extension, to suggest them the next time
    private const PERMISSIONS_COOKIE = 'twitch_permissions';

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
        return $this->authService->login(AuthService::TARGET_EXTENSION, TwitchPermission::cases());
    }

    /**
     * Login via Twitch, the same for the site and the extension.
     * The extension comes here from /oauth/authorize: first the user chooses the Twitch permissions to give.
     */
    public function login(Request $request)
    {
        $redirect = $request->query('redirect');
        if (is_string($redirect) && str_starts_with($redirect, '/') && !str_starts_with($redirect, '//') && !str_contains($redirect, '\\')) {
            session(['auth_redirect' => $redirect]);
        } else {
            session()->forget('auth_redirect');
            $redirect = null;
        }

        if ($redirect && $this->isExtensionLogin($redirect)) {
            $previous = $request->cookie(self::PERMISSIONS_COOKIE);
            // The permission the user asks for in the extension
            parse_str((string) parse_url($redirect, PHP_URL_QUERY), $params);
            $requested = $params['twitch_permission'] ?? null;

            return view('oauth.permissions', [
                'permissions' => TwitchPermission::cases(),
                // All are on at the first login, then the last choice of the user is kept
                'selected' => is_string($previous)
                    ? TwitchPermission::fromValues([...explode(' ', $previous), $requested])
                    : TwitchPermission::cases(),
            ]);
        }

        return $this->authService->login(AuthService::TARGET_SERVER);
    }

    /**
     * Login of the extension with the chosen Twitch permissions.
     */
    public function loginWithPermissions(Request $request)
    {
        $validated = $request->validate([
            'permissions' => 'nullable|array',
            'permissions.*' => 'string',
        ]);
        $permissions = TwitchPermission::fromValues($validated['permissions'] ?? []);

        Cookie::queue(Cookie::make(
            self::PERMISSIONS_COOKIE,
            implode(' ', array_map(fn(TwitchPermission $permission) => $permission->value, $permissions)),
            60 * 24 * 365
        ));

        return $this->authService->login(AuthService::TARGET_SERVER, $permissions);
    }

    public function callback()
    {
        $data = $this->authService->callback();

        // TODO(remove-legacy-extension-auth): the check of the target goes away with the login of the old versions of the extension
        if ($data->target === AuthService::TARGET_SERVER && $data->success) {
            // Without a page to return to: the dashboard is only for admins, the others go to the home page
            $default = Auth::user()?->isAdmin() ? '/dashboard' : '/';
            $redirect = session()->pull('auth_redirect', $default);
            if ($this->isExtensionLogin($redirect)) PromptExtensionLogin::complete();

            return Redirect::to($redirect);
        }
        return view('auth', ['jsonPageData' => $data->toArray()]);
    }

    /**
     * Whether the login returns to the authorization of the extension.
     */
    private function isExtensionLogin(string $redirect): bool
    {
        return parse_url($redirect, PHP_URL_PATH) === '/oauth/authorize';
    }
}
