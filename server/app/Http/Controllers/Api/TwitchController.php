<?php

namespace App\Http\Controllers\Api;

use App\Enums\TwitchContentClassification;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Resources\SuccessResource;
use App\Http\Resources\Twitch\TwitchTokenResource;
use App\Services\TwitchService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rules\Enum;

class TwitchController extends Controller
{
    public function __construct(
        protected TwitchService $twitchService
    ) {}

    /**
     * Get new Twitch tokens by the refresh token: for the old versions of the extension (API v2), which keep the Twitch tokens themselves.
     *
     * @deprecated Only for API v2: the new versions of the extension never get the Twitch refresh token.
     * TODO(remove-legacy-extension-auth): delete with API v2.
     */
    public function refreshToken(Request $request)
    {
        $validated = $request->validate([
            'grant_type' => 'required|in:refresh_token',
            'refresh_token' => 'required|string'
        ]);

        $tokens = $this->twitchService->refreshTokens($validated['refresh_token']);

        // The tokens kept on the server stay current, if they are the user's
        $this->twitchService->saveUserTokens($request->user(), $tokens, $validated['refresh_token']);

        return new TwitchTokenResource($tokens);
    }

    /**
     * Twitch access token.
     */
    public function token(Request $request)
    {
        $tokens = $this->twitchService->userTokens($request->user());
        if (!$tokens) throw ApiException::notFound();

        return new SuccessResource([
            'access_token' => $tokens->accessToken,
            'expires_at' => $tokens->expiresAt,
        ]);
    }

    /**
     * Twitch access token of the user kept on the server.
     * Only needed while the old versions of the extension send their own token.
     *
     * @deprecated TODO(remove-legacy-extension-auth): then the service takes the kept token itself.
     *
     * @throws ApiException if the server has no Twitch tokens of the user (they log in again)
     */
    private function userAccessToken(Request $request): string
    {
        $tokens = $this->twitchService->userTokens($request->user());
        if (!$tokens) throw ApiException::notFound();

        return $tokens->accessToken;
    }

    /**
     * Checks whether the stream is live on Twitch.
     */
    public function streamStatus(Request $request)
    {
        // TODO(remove-legacy-extension-auth): the old versions of the extension send their Twitch token; the new ones use the token kept on the server
        $validated = $request->validate(['access_token' => 'nullable|string']);

        $data = $this->twitchService->stream(
            accessToken: $validated['access_token'] ?? $this->userAccessToken($request),
            user: $request->user()
        );

        return new SuccessResource([
            'is_live' => $data ? $data->isLive : false
        ]);
    }

    /**
     * Updates content classification tags for the user's Twitch channel.
     */
    public function contentClassification(Request $request)
    {
        $validated = $request->validate([
            // TODO(remove-legacy-extension-auth): the old versions of the extension send their Twitch token; the new ones use the token kept on the server
            'access_token' => 'nullable|string',
            'enabled' => 'required|boolean',
            'ids' => 'required|array',
            'ids.*' => [new Enum(TwitchContentClassification::class)]
        ]);

        $this->twitchService->updateContentClassification(
            accessToken: $validated['access_token'] ?? $this->userAccessToken($request),
            user: $request->user(),
            ids: $validated['ids'],
            enabled: $validated['enabled']
        );

        return new SuccessResource(null);
    }
}
