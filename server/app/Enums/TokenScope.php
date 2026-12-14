<?php

namespace App\Enums;

enum TokenScope: string
{
    // The name and the avatar of the user
    case USER_READ = 'user:read';
    // The timecodes of the user: the lists and the timecode in the editor
    case TIMECODES_READ = 'timecodes:read';
    // The timecodes of the user: adding, editing, deleting
    case TIMECODES_WRITE = 'timecodes:write';
    // The Twitch channel of the user: the stream status, the content labels, the token for the chat
    case TWITCH_MANAGE = 'twitch:manage';
    /**
     * @deprecated The scope of the tokens of the old versions of the extension (API v2), all their features in one.
     * TODO(remove-legacy-extension-auth)
     */
    case EXTENSION = 'extension';

    /**
     * Translation keys for Passport::tokensCan, shown on the consent page of the login (lang/*.json).
     */
    public function description(): string
    {
        return match ($this) {
            self::USER_READ => 'scopeUserRead',
            self::TIMECODES_READ => 'scopeTimecodesRead',
            self::TIMECODES_WRITE => 'scopeTimecodesWrite',
            self::TWITCH_MANAGE => 'scopeTwitchManage',
            self::EXTENSION => 'scopeExtension',
        };
    }

    /**
     * The group of the scope on the consent page: the scopes of one group are shown in one row
     * (its name is the translation key in lang/*.json).
     */
    public function group(): string
    {
        return match ($this) {
            self::USER_READ => 'profile',
            self::TIMECODES_READ, self::TIMECODES_WRITE => 'timecodes',
            self::TWITCH_MANAGE => 'twitch',
            self::EXTENSION => 'extension',
        };
    }

    /**
     * All the scopes with their descriptions, for Passport::tokensCan.
     */
    public static function descriptions(): array
    {
        return array_combine(
            array_map(fn(self $scope) => $scope->value, self::cases()),
            array_map(fn(self $scope) => $scope->description(), self::cases()),
        );
    }
}
