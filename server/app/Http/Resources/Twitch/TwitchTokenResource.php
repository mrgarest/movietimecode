<?php

namespace App\Http\Resources\Twitch;

use App\Http\Resources\SuccessResource;
use Illuminate\Http\Request;

/**
 * Twitch tokens for the old versions of the extension, which keep them themselves (POST /v2/twitch/token).
 *
 * @deprecated The new versions of the extension never get the Twitch refresh token. TODO(remove-legacy-extension-auth)
 */
class TwitchTokenResource extends SuccessResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'access_token' => $this->resource->accessToken,
            'refresh_token' => $this->resource->refreshToken,
            'expires_at' => $this->resource->expiresAt
        ];
    }
}
