@extends('layouts.app')

@section('head')
    <meta name="robots" content="noindex, nofollow" />
    <title>{{ __('accessRequest') }}</title>
@endsection

@php
    use App\Enums\TokenScope;
    use Illuminate\Support\Str;

    // The scopes by groups (TokenScope::group): one row per group, the descriptions of its scopes in one line
    $groups = collect($scopes)
        ->groupBy(fn($scope) => TokenScope::tryFrom($scope->id)?->group() ?? 'other')
        ->map(fn($items) => Str::ucfirst($items->map(fn($scope) => __($scope->description))->join(', ')));

    // The icons of the groups (lucide)
    $icons = [
        'profile' => '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
        'timecodes' => '<path d="M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3Z"/><path d="m6.2 5.3 3.1 3.9"/><path d="m12.4 3.4 3.1 4"/><path d="M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
        'twitch' => '<path d="M21 2H3v16h5v4l4-4h5l4-4V2zm-10 9V7m5 4V7"/>',
        'other' => '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
    ];
@endphp

{{-- In the style of the dialogs of the site (AlertDialog, Button): the page asks for the access of the extension --}}
@section('body')
    <div class="min-h-screen flex items-center justify-center p-4 bg-black/50">
        <div class="w-full max-w-md rounded-lg bg-background border border-border p-6 shadow-lg grid gap-6">
            {{-- Who asks and for which account --}}
            <div class="flex flex-col items-center gap-4 text-center">
                <div class="flex items-center gap-3">
                    <img src="/favicon.png" alt="" class="size-14 rounded-full border border-border bg-input/30 p-2">
                    <div class="flex gap-1">
                        <span class="size-1 rounded-full bg-muted-foreground"></span>
                        <span class="size-1 rounded-full bg-muted-foreground"></span>
                        <span class="size-1 rounded-full bg-muted-foreground"></span>
                    </div>
                    @if ($user->picture)
                        <img src="{{ $user->picture }}" alt="" class="size-14 rounded-full border border-border object-cover">
                    @else
                        <div class="size-14 rounded-full border border-border bg-input/30 flex items-center justify-center text-lg font-semibold text-foreground">
                            {{ Str::upper(Str::substr($user->username, 0, 1)) }}
                        </div>
                    @endif
                </div>
                <div class="grid gap-1">
                    <div class="text-lg font-semibold text-foreground">{{ $client->name }}</div>
                    <div class="text-sm text-foreground">
                        {!! __('oauthDescription', ['user' => '<b class="font-semibold underline underline-offset-4">' . e($user->username) . '</b>']) !!}
                    </div>
                </div>
            </div>

            @if ($groups->isNotEmpty())
                {{-- The descriptions of the scopes from Passport::tokensCan --}}
                <div class="divide-y divide-border">
                    @foreach ($groups as $group => $details)
                        <div class="flex items-start gap-3 py-3">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-5 shrink-0 mt-0.5 text-foreground">{!! $icons[$group] ?? $icons['other'] !!}</svg>
                            <div class="grid gap-0.5">
                                <div class="text-sm font-semibold text-foreground">{{ __($group) }}</div>
                                <div class="text-sm text-muted-foreground">{{ $details }}</div>
                            </div>
                        </div>
                    @endforeach
                </div>
            @endif

            <div class="grid grid-cols-2 gap-4">
                <form method="post" action="{{ route('passport.authorizations.deny') }}">
                    @csrf
                    @method('DELETE')
                    <input type="hidden" name="state" value="">
                    <input type="hidden" name="client_id" value="{{ $client->getKey() }}">
                    <input type="hidden" name="auth_token" value="{{ $authToken }}">
                    <button type="submit"
                        class="inline-flex w-full items-center justify-center whitespace-nowrap h-9 px-4 py-2 rounded-md text-sm font-medium text-foreground border border-input bg-input/30 shadow-xs cursor-pointer select-none transition-all outline-none hover:bg-input/50 focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]">{{ __('deny') }}</button>
                </form>
                <form method="post" action="{{ route('passport.authorizations.approve') }}">
                    @csrf
                    <input type="hidden" name="state" value="">
                    <input type="hidden" name="client_id" value="{{ $client->getKey() }}">
                    <input type="hidden" name="auth_token" value="{{ $authToken }}">
                    <button type="submit"
                        class="inline-flex w-full items-center justify-center whitespace-nowrap h-9 px-4 py-2 rounded-md text-sm font-medium bg-primary text-primary-foreground cursor-pointer select-none transition-all outline-none hover:bg-primary/90 focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]">{{ __('allow') }}</button>
                </form>
            </div>
        </div>
    </div>
@endsection
