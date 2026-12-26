<?php

namespace App\Models;

use App\Enums\AuthProvider;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Builder;

class UserProvider extends Model
{
    protected $fillable = [
        'user_id',
        'provider',
        'account_id',
        'name',
        'access_token',
        'refresh_token',
        'token_expires_at',
        'scopes',
        'expires_at',
        'created_at',
        'updated_at',
    ];

    protected $hidden = [
        'access_token',
        'refresh_token',
    ];

    protected $casts = [
        'user_id' => 'int',
        'provider' => 'string',
        'account_id' => 'string',
        'name' => 'string',
        'access_token' => 'encrypted',
        'refresh_token' => 'encrypted',
        'token_expires_at' => 'datetime',
        'scopes' => 'array',
        'created_at' => 'datetime',
        'updated_at' => 'datetime',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function scopeProvider(Builder $query, AuthProvider $provider): Builder
    {
        return $query->where('provider', $provider->value);
    }

    public function scopeAccountId(Builder $query, string $accountId): Builder
    {
        return $query->where('account_id', $accountId);
    }
}
