<?php

namespace App\Enums;

/**
 * Permissions of the provider for the features of the extension: the user chooses them before the login of the extension.
 */
enum TwitchPermission: string
{
    case PROFILE = 'profile';
    case CHAT = 'chat';
    case BROADCAST = 'broadcast';

    /**
     * The scopes of the permission.
     *
     * @return array<string>
     */
    public function scopes(): array
    {
        return match ($this) {
            self::PROFILE => ['user:read:email'],
            self::CHAT => ['chat:read', 'chat:edit'],
            self::BROADCAST => ['channel:manage:broadcast'],
        };
    }

    /**
     * Whether the permission is requested at every login, of the site too: the user cannot turn it off.
     */
    public function isBase(): bool
    {
        return $this === self::PROFILE;
    }

    /**
     * Translation key of the name of the permission on the page of the choice.
     */
    public function title(): string
    {
        return match ($this) {
            self::PROFILE => 'permissionProfile',
            self::CHAT => 'permissionChat',
            self::BROADCAST => 'permissionBroadcast',
        };
    }

    /**
     * Translation key of the explanation what the permission allows and why it is needed.
     */
    public function description(): string
    {
        return $this->title() . 'Description';
    }

    /**
     * The permissions by their values, unknown values are skipped.
     *
     * @return array<self>
     */
    public static function fromValues(array $values): array
    {
        return array_values(array_filter(self::cases(), fn(self $permission) => in_array($permission->value, $values, true)));
    }

    /**
     * The scopes to request at the login: of the base permissions and of the given ones.
     *
     * @param array<self> $permissions
     * @return array<string>
     */
    public static function scopesOf(array $permissions): array
    {
        $requested = array_filter(self::cases(), fn(self $permission) => $permission->isBase() || in_array($permission, $permissions, true));

        return array_merge(...array_map(fn(self $permission) => $permission->scopes(), array_values($requested)));
    }

    /**
     * The permissions covered by the given scopes.
     *
     * @param array<string> $scopes
     * @return array<self>
     */
    public static function grantedBy(array $scopes): array
    {
        return array_values(array_filter(self::cases(), fn(self $permission) => !array_diff($permission->scopes(), $scopes)));
    }
}
