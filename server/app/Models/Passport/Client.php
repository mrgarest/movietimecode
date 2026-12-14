<?php

namespace App\Models\Passport;

use Illuminate\Contracts\Auth\Authenticatable;
use Laravel\Passport\Client as PassportClient;

class Client extends PassportClient
{
    /**
     * Own clients (the extension) get the tokens without the consent screen: the login is one for the site and the extension.
     * Other clients (for example, forks of the extension) show the screen once.
     *
     * @param  \Laravel\Passport\Scope[]  $scopes
     */
    public function skipsAuthorization(Authenticatable $user, array $scopes): bool
    {
        return in_array((string) $this->getKey(), config('passport.first_party_clients', []), true);
    }
}
