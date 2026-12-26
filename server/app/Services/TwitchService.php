<?php

namespace App\Services;

use App\Cache\TwitchCacheKey;
use App\Clients\TwitchClient;
use App\DTO\Auth\TwitchAuthData;
use App\DTO\Twitch\StreamStatusData;
use App\Enums\TwitchContentClassification;
use App\Enums\TwitchPermission;
use App\Exceptions\ApiException;
use App\Models\User;
use App\Models\UserProvider;
use Carbon\Carbon;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

class TwitchService
{
    public function __construct(
        protected TwitchClient $twitchClient
    ) {}

    public function getAccountId(User $user): ?string
    {
        return Cache::remember(TwitchCacheKey::accountId($user->id), Carbon::now()->addMinutes(4), function () use ($user) {
            return $user->twitchProvider()->value('account_id');
        });
    }

    /**
     * Gets new Twitch tokens of the user by their refresh token.
     *
     * @param string $refreshToken
     * @return TwitchAuthData
     */
    public function refreshTokens(string $refreshToken): TwitchAuthData
    {
        $data = $this->twitchClient->refreshToken($refreshToken);

        if (!$data) throw ApiException::clientResponseNotReceived();

        return TwitchAuthData::fromTwitch($data);
    }

    /**
     * Twitch tokens of the user saved at the last login. An expired access token is refreshed and saved.
     *
     * @param User $user
     * @return TwitchAuthData|null null if there are no tokens (the user has not logged in since they are saved)
     */
    public function userTokens(User $user): ?TwitchAuthData
    {
        $provider = $user->twitchProvider()->first();
        $tokens = $provider ? $this->storedTokens($provider) : null;
        if (!$tokens) return null;

        // A minute in reserve, so the token does not expire on the way to the extension
        if ($tokens->expiresAt - 60 <= Carbon::now()->timestamp) {
            $tokens = $this->refreshTokens($tokens->refreshToken);
            $this->saveTokens($provider, $tokens);
        }

        return $tokens;
    }

    /**
     * Saves the refreshed Twitch tokens of the user.
     *
     * @param User $user
     * @param TwitchAuthData $tokens
     * @param string|null $usedRefreshToken The refresh token that was used to get the new tokens. If it is not the same as the one stored on the server, the new tokens are not saved.
     *
     * @deprecated Only for the refresh of the Twitch tokens by the old versions of the extension (POST /v2/twitch/token).
     * TODO(remove-legacy-extension-auth): the new login and userTokens() save with saveTokens().
     */
    public function saveUserTokens(User $user, TwitchAuthData $tokens, ?string $usedRefreshToken = null): void
    {
        $provider = $user->twitchProvider()->first();
        if (!$provider) return;
        if ($usedRefreshToken !== null && $this->storedTokens($provider)?->refreshToken !== $usedRefreshToken) return;

        $this->saveTokens($provider, $tokens);
    }

    /**
     * Writes the Twitch tokens to the provider of the user: at the login and after a refresh.
     * Through the model, so the tokens are encrypted by its casts.
     * Not fatal: if they cannot be saved, the login or the request goes on, only the Twitch features wait for the next save.
     */
    public function saveTokens(UserProvider $provider, TwitchAuthData $tokens): void
    {
        try {
            $provider->update([
                'access_token' => $tokens->accessToken,
                'refresh_token' => $tokens->refreshToken,
                'token_expires_at' => Carbon::createFromTimestamp($tokens->expiresAt),
                ...($tokens->scopes !== null ? ['scopes' => $tokens->scopes] : []),
            ]);
        } catch (\Throwable $e) {
            Log::error('Failed to save the Twitch tokens of the user', ['user_id' => $provider->user_id, 'error' => $e->getMessage()]);
        }
    }

    /**
     * The Twitch permissions granted by the user at the login.
     *
     * @return array<TwitchPermission>
     */
    public function grantedPermissions(User $user): array
    {
        $provider = $user->twitchProvider()->first();
        if (!$provider?->getRawOriginal('access_token')) return [];

        // The tokens saved before the choice of the permissions have all of them
        $permissions = $provider->scopes === null ? TwitchPermission::cases() : TwitchPermission::grantedBy($provider->scopes);

        return array_values(array_filter($permissions, fn(TwitchPermission $permission) => !$permission->isBase()));
    }

    /**
     * The Twitch tokens saved in the provider, decrypted.
     * null if there are none or they cannot be decrypted (encrypted with another APP_KEY): the user gets new ones at the next login.
     */
    private function storedTokens(UserProvider $provider): ?TwitchAuthData
    {
        try {
            $accessToken = $provider->access_token;
            $refreshToken = $provider->refresh_token;
        } catch (DecryptException) {
            return null;
        }
        if (!$accessToken || !$refreshToken) return null;

        return new TwitchAuthData(
            accessToken: $accessToken,
            refreshToken: $refreshToken,
            expiresAt: $provider->token_expires_at?->timestamp ?? 0,
            scopes: $provider->scopes,
        );
    }

    /**
     * Get information about stream.
     * 
     * @param string $accessToken
     * @param User $user
     * @return StreamStatusData|null
     */
    public function stream(string $accessToken, User $user): ?StreamStatusData
    {
        $accountId = $this->getAccountId($user);

        $data = Cache::remember(TwitchCacheKey::stream($accountId), Carbon::now()->addMinutes(5), function () use ($accountId, $accessToken) {
            return $this->twitchClient->stream($accessToken, $accountId);
        });

        return $data ? StreamStatusData::fromTwitch($data) : null;
    }

    /**
     * Updates content classification tags for the user's Twitch channel.
     * 
     * @param string $accessToken
     * @param User $user
     * @param array<int> $ids
     * @param bool $enabled
     * @return StreamStatusData|null
     */
    public function updateContentClassification(string $accessToken, User $user, array $ids, bool $enabled)
    {
        $accountId = $this->getAccountId($user);

        // Transform internal IDs into Twitch API tag format
        $labels = collect($ids)
            ->map(fn($id) => TwitchContentClassification::tryFrom($id))
            ->filter()
            ->map(fn(TwitchContentClassification $enum) => [
                'id' => $enum->toTwitchLabel(),
                'is_enabled' => $enabled
            ])
            ->values()
            ->toArray();
        if (empty($labels)) return;

        $this->twitchClient->channels($accessToken, $accountId, ['content_classification_labels' => $labels]);
    }
}
