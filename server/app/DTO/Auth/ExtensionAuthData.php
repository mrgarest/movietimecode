<?php

namespace App\DTO\Auth;

use App\Enums\RoleId;
use App\Models\User;
use Carbon\Carbon;
use Laravel\Passport\PersonalAccessTokenResult;

/**
 * @deprecated The login of the old versions of the extension, before the OAuth login. TODO(remove-legacy-extension-auth)
 */
readonly class ExtensionAuthData
{
    public function __construct(
        public int $id,
        public RoleId $role,
        public string $username,
        public ?string $picture,
        public string $accessToken,
        public int $expiresAt,
        public ?TwitchAuthData $twitch = null,
    ) {}

    public static function fromModel(User $user, PersonalAccessTokenResult $token, ?TwitchAuthData $twitch = null): self
    {
        return new self(
            id: $user->id,
            role: $user->role_id,
            username: $user->username,
            picture: $user->picture,
            accessToken: $token->accessToken,
            expiresAt: Carbon::now()->addMonths(10)->timestamp,
            twitch: $twitch,
        );
    }
}
