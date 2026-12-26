<?php

namespace App\Services;

use App\DTO\Auth\CallbackAuthData;
use App\DTO\Auth\ExtensionAuthData;
use App\DTO\Auth\TwitchAuthData;
use App\Enums\AuthProvider;
use App\Enums\RoleId;
use App\Enums\TokenScope;
use App\Enums\TwitchPermission;
use App\Exceptions\ApiException;
use App\Models\ExpansionAuth;
use App\Models\User;
use App\Models\UserProvider;
use Carbon\Carbon;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Laravel\Socialite\Socialite;
use Laravel\Socialite\Two\TwitchProvider;

class AuthService
{
    public function __construct(
        protected TwitchService $twitchService
    ) {}

    /** @deprecated Needed only while the old versions of the extension log in via the same callback. TODO(remove-legacy-extension-auth) */
    public const SESSION_TARGET_KEY = 'login_target';
    public const TARGET_EXTENSION = 'extension';
    public const TARGET_SERVER = 'server';

    /** 
     * Whether the Twitch tokens should be saved on the server for the Twitch features, or only used for the login.
     */
    private const SESSION_SAVE_TOKENS_KEY = 'login_save_twitch_tokens';

    /**
     * Redirect the user of the application to the provider's authentication screen.
     *
     * @param string $target
     * @param array<TwitchPermission>|null $permissions
     * @return RedirectResponse
     */
    public function login(string $target, ?array $permissions = null): RedirectResponse
    {
        // TODO(remove-legacy-extension-auth): the target is needed only while the old versions of the extension log in here
        session([
            self::SESSION_TARGET_KEY => $target,
            self::SESSION_SAVE_TOKENS_KEY => $permissions !== null,
        ]);

        /** @var TwitchProvider $driver */
        $driver = Socialite::driver(AuthProvider::TWITCH->value);

        return $driver->setScopes(TwitchPermission::scopesOf($permissions ?? []))->redirect();
    }

    /**
     * Handling the result of authorization via Socialite.
     * 
     * @return CallbackAuthData
     */
    public function callback(): CallbackAuthData
    {
        $provider = AuthProvider::TWITCH;
        // TODO(remove-legacy-extension-auth): see SESSION_TARGET_KEY
        $target = session()->pull(self::SESSION_TARGET_KEY, null);
        $saveTokens = session()->pull(self::SESSION_SAVE_TOKENS_KEY, false);

        try {
            $socialite = Socialite::driver($provider->value)->user();
        } catch (\Exception $ex) {
            Log::error("Socialite error: " . $ex->getMessage());
            return new CallbackAuthData(
                success: false,
                target: $target,
                langKey: 'auth.failed'
            );
        }

        try {
            $data = DB::transaction(function () use ($socialite, $provider, $target) {
                $userProvider = UserProvider::with(['user' => fn($q) => $q->withTrashed()])
                    ->provider($provider)
                    ->accountId($socialite->id)
                    ->first();

                if ($userProvider) {
                    $user = $userProvider->user;

                    if ($user->trashed()) {
                        return new CallbackAuthData(
                            success: false,
                            target: $target,
                            langKey: 'auth.accountHasBeenDeleted'
                        );
                    }

                    if ($user->deactivated_at !== null) {
                        return new CallbackAuthData(
                            success: false,
                            target: $target,
                            langKey: 'auth.accountHasBeenDeactivated'
                        );
                    }

                    // Updating data every time you log in
                    $user->update([
                        'username' => $socialite->name ?? $socialite->nickname,
                        'picture' => $socialite->avatar,
                        'last_login_at' => Carbon::now()
                    ]);

                    $userProvider->update([
                        'name' => $socialite->name,
                    ]);
                } else {
                    // Create a new user if not previously registered
                    $user = User::create([
                        'role_id' => RoleId::USER->value,
                        'username' => $socialite->name ?? $socialite->nickname,
                        'email' => null,
                        'picture' => $socialite->avatar,
                        'last_login_at' => Carbon::now()
                    ]);

                    UserProvider::create([
                        'user_id' => $user->id,
                        'provider' => $provider->value,
                        'account_id' => $socialite->id,
                        'name' => $socialite->name,
                    ]);
                }

                switch ($target) {
                    case self::TARGET_EXTENSION:
                        // TODO(remove-legacy-extension-auth): the login of the old versions of the extension
                        // Extension login uses temporary tokens
                        $token = Str::random(64);
                        ExpansionAuth::create([
                            'user_id' => $user->id,
                            'token' => $token,
                            'payload' => [
                                'twitch' => TwitchAuthData::fromSocialite($socialite)->toArray()
                            ],
                            'expires_at' => Carbon::now()->addMinutes(5),
                        ]);
                        // The login of old versions of the extension also logs in on the site
                        Auth::login($user, true);
                        break;
                    case self::TARGET_SERVER:
                        // The site uses the session (HttpOnly cookie); requests of the site to the API
                        // are authenticated by the cookie of Passport (CreateFreshApiToken)
                        $token = null;
                        Auth::login($user, true);
                        break;
                    default:
                        return new CallbackAuthData(
                            success: false,
                            target: $target,
                            langKey: 'auth.failed'
                        );
                }

                return new CallbackAuthData(
                    success: true,
                    target: $target,
                    id: $user->id,
                    token: $token
                );
            });

            if ($data->success && $saveTokens) $this->saveTwitchTokens($provider, $socialite);

            return $data;
        } catch (\Throwable $ex) {
            Log::error("transaction error: " . $ex->getMessage());
            return new CallbackAuthData(
                success: false,
                target: $target,
                langKey: 'auth.failedCreateUser'
            );
        }
    }

    /**
     * Keeps the Twitch tokens of the login on the server (encrypted), for the Twitch features.
     */
    protected function saveTwitchTokens(AuthProvider $provider, \Laravel\Socialite\Contracts\User $socialite): void
    {
        $userProvider = UserProvider::provider($provider)->accountId($socialite->id)->first();
        if (!$userProvider) return;

        $this->twitchService->saveTokens($userProvider, TwitchAuthData::fromSocialite($socialite));
    }

    /**
     * Exchange a temporary extension token for a permanent Access Token and user data.
     *
     * @deprecated The login of the old versions of the extension, before the OAuth login.
     * TODO(remove-legacy-extension-auth): delete when they are no longer installed.
     *
     * @param int $id
     * @param string $token
     * @return RedirectResponse
     */
    public function extensionAuth(int $id, string $token): ExtensionAuthData
    {
        $userToken = ExpansionAuth::with('user')
            ->userId($id)
            ->token($token)
            ->first();

        $user = $userToken->user ?? null;
        if (!$userToken || !$user) throw ApiException::userNotFound();

        $twitch = TwitchAuthData::fromPayload($userToken->payload['twitch'] ?? null);

        ExpansionAuth::userId($user->id)->delete();

        $tokenResult = $user->createToken('Extension', [TokenScope::EXTENSION->value]);

        return ExtensionAuthData::fromModel($user, $tokenResult, $twitch);
    }
}
