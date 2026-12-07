<?php

namespace App\Console\Commands;

use App\Cache\CompanyCacheKey;
use App\Helpers\CompanyHelper;
use App\Models\Company;
use App\Models\MovieCompany;
use Illuminate\Console\Command;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class NormalizeCompanies extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'companies:normalize {--dry-run : Only show what would be changed}';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Bring company names to one form (CompanyHelper::normalizeName) and merge the companies that become the same';

    /**
     * Official spelling of names whose case in the database is wrong.
     */
    private const SPELLING = [
        'kadokawa' => 'KADOKAWA',
        'toho' => 'TOHO',
        'toho-towa' => 'TOHO-TOWA',
        'phantom film' => 'Phantom Film',
    ];

    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        $dryRun = (bool) $this->option('dry-run');

        // Companies grouped by the normalized name, only the groups that change something
        $groups = Company::query()
            ->withCount(['movieCompanies as links_count'])
            ->get(['id', 'name', 'country'])
            ->groupBy(fn(Company $c) => mb_strtolower(CompanyHelper::normalizeName($c->name)))
            ->map(fn(Collection $companies, string $key) => [
                // The official spelling, otherwise the name of the most used company ("Toho", "TOHO")
                'name' => self::SPELLING[$key]
                    ?? CompanyHelper::normalizeName($companies->sortByDesc('links_count')->first()->name),
                'companies' => $companies,
            ])
            ->filter(fn(array $g) => $g['companies']->count() > 1 || $g['companies']->first()->name !== $g['name']);

        if ($groups->isEmpty()) {
            $this->info('Nothing to change.');
            return self::SUCCESS;
        }

        $this->table(
            ['result', 'companies (links)'],
            $groups->map(fn(array $g) => [
                $g['name'],
                $g['companies']->map(fn(Company $c) => "{$c->name} ({$c->links_count})")->join(', '),
            ])->values()->all()
        );

        if ($dryRun) {
            $this->info("Dry run: {$groups->count()} groups would be changed.");
            return self::SUCCESS;
        }

        if (!$this->confirm("Change {$groups->count()} groups?")) return self::SUCCESS;

        $movieIds = collect();
        foreach ($groups as $group) {
            $movieIds = $movieIds->merge($this->mergeGroup($group['name'], $group['companies']));
        }

        foreach ($movieIds->unique() as $movieId) Cache::forget(CompanyCacheKey::forMovie($movieId));

        $this->info("Done: {$groups->count()} groups, {$movieIds->unique()->count()} movies updated.");

        return self::SUCCESS;
    }

    /**
     * Merges the companies into one with the normalized name.
     *
     * @param Collection<int, Company> $companies
     * @return Collection<int, int> IDs of the affected movies
     */
    private function mergeGroup(string $name, Collection $companies): Collection
    {
        // The company that stays: the one that already has the name, otherwise the most used one
        $target = $companies->first(fn(Company $c) => $c->name === $name)
            ?? $companies->sortByDesc('links_count')->first();
        $others = $companies->reject(fn(Company $c) => $c->id === $target->id);

        return DB::transaction(function () use ($name, $target, $others) {
            $movieIds = MovieCompany::whereIn('company_id', $others->pluck('id')->push($target->id))->pluck('movie_id');

            foreach ($others as $other) {
                // Links that the target already has (the same movie and role) are removed, the rest move to the target
                MovieCompany::where('company_id', $other->id)
                    ->whereExists(fn($q) => $q->select(DB::raw(1))
                        ->from('movie_companies as mc')
                        ->whereColumn('mc.movie_id', 'movie_companies.movie_id')
                        ->whereColumn('mc.role_id', 'movie_companies.role_id')
                        ->where('mc.company_id', $target->id))
                    ->delete();
                MovieCompany::where('company_id', $other->id)->update(['company_id' => $target->id]);

                if (!$target->country && $other->country) $target->country = $other->country;

                Cache::forget(CompanyCacheKey::name($other->name));
                $other->delete();
            }

            if ($target->name !== $name) {
                Cache::forget(CompanyCacheKey::name($target->name));
                $target->name = $name;
            }
            $target->save();
            Cache::forget(CompanyCacheKey::name($name));

            return $movieIds;
        });
    }
}
