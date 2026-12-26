@extends('layouts.app')

@section('head')
    <meta name="robots" content="noindex, nofollow" />
    <title>{{ __('permissionsTitle') }}</title>
@endsection

@section('body')
    <div class="min-h-screen flex items-center justify-center p-4 bg-black/50">
        <form method="post" action="{{ route('login.permissions') }}"
            class="w-full max-w-md rounded-lg bg-background border border-border p-6 shadow-lg grid gap-6">
            @csrf
            <div class="flex flex-col items-center gap-4 text-center">
                <img src="/favicon.png" alt="" class="size-14 rounded-full border border-border bg-input/30 p-2">
                <div class="grid gap-1">
                    <h1 class="text-lg font-semibold text-foreground">{{ __('permissionsTitle') }}</h1>
                    <p class="text-sm text-muted-foreground">{{ __('permissionsDescription', ['provider' => __('twitch')]) }}</p>
                </div>
            </div>

            <div id="permissions" class="group -my-3 divide-y divide-border">
                @foreach ($permissions as $permission)
                    <label @class(['flex items-center justify-between gap-4 py-3', 'opacity-50' => $permission->isBase(), 'cursor-pointer group-inert:opacity-50' => !$permission->isBase()])>
                        <span class="grid gap-0.5">
                            <span class="text-sm font-semibold text-foreground">{{ __($permission->title()) }}</span>
                            <span class="text-sm text-muted-foreground">{{ __($permission->description()) }}</span>
                        </span>
                        <input type="checkbox" role="switch" name="permissions[]" value="{{ $permission->value }}" @checked($permission->isBase() || in_array($permission, $selected, true)) @disabled($permission->isBase())
                            class="appearance-none inline-flex h-6 w-10 shrink-0 items-center rounded-full border border-transparent bg-input shadow-xs cursor-pointer disabled:cursor-not-allowed transition-all outline-none checked:bg-primary focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] before:block before:size-5 before:rounded-full before:bg-foreground before:transition-transform checked:before:translate-x-[calc(100%-2px)] checked:before:bg-primary-foreground">
                    </label>
                @endforeach
            </div>

            <button type="submit"
                class="group inline-flex w-full items-center justify-center gap-2 whitespace-nowrap h-9 px-4 py-2 rounded-md text-sm font-medium bg-primary text-primary-foreground cursor-pointer select-none transition-all outline-none hover:bg-primary/90 focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] disabled:opacity-50 disabled:pointer-events-none">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" class="size-4 animate-spin hidden group-disabled:block"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>
                {{ __('continueWith', ['provider' => __('twitch')]) }}
            </button>
        </form>
    </div>
    <script>
        const button = document.querySelector('button[type="submit"]');
        const permissions = document.getElementById('permissions');
        const setLoading = (isLoading) => button.disabled = permissions.inert = isLoading;
        button.form.addEventListener('submit', () => setLoading(true));
        window.addEventListener('pageshow', () => setLoading(false));
    </script>
@endsection
