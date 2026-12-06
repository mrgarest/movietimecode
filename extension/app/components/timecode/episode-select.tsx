import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import config from "config";
import { fetchBackground } from "@/utils/fetch";
import { TvSeasonsResponse } from "@/types/timecode";
import { Input } from "@/app/components/ui/input";
import { Spinner } from "@/app/components/ui/spinner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/app/components/ui/select";
import i18n from "@/lib/i18n";

interface RootProps {
    movieId: number | null;
    season: number | null;
    episode: number | null;
    userEpisodes: { season: number | null; episode: number | null }[];
    onlyEpisodes?: { season: number | null; episode: number | null }[] | null;
    onChange: (season: number | null, episode: number | null) => void;
};

/**
 * Query of the seasons of a TV series, the editor loads it in advance so the step opens already filled.
 */
export const tvSeasonsQuery = (movieId: number | null) => ({
    queryKey: ["tv-seasons", movieId],
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
        const response = await fetchBackground<TvSeasonsResponse>(`${config.baseUrl}/api/v3/movies/${movieId}/seasons`);
        if (!response.success) throw new Error(String(response.error?.code ?? "unknownError"));
        return response.seasons ?? [];
    },
});

export default function EpisodeSelect({ movieId, season, episode, userEpisodes, onlyEpisodes = null, onChange }: RootProps) {
    const seasonsQuery = useQuery({
        ...tvSeasonsQuery(movieId),
        enabled: movieId != null && onlyEpisodes == null,
    });
    const seasons = seasonsQuery.data ?? [];
    const isManual = seasonsQuery.isError || (seasonsQuery.isSuccess && seasons.length === 0);

    useEffect(() => {
        const data = seasonsQuery.data;
        if (season == null && data?.length === 1) onChange(data[0].season, null);
    }, [seasonsQuery.data]);

    if (onlyEpisodes) return <OnlyEpisodesSelect episodes={onlyEpisodes} season={season} episode={episode} onChange={onChange} />;

    if (movieId == null || seasonsQuery.isLoading) return <div className="w-72 flex justify-center py-2"><Spinner /></div>;

    if (isManual) return <ManualEpisode season={season} episode={episode} onChange={onChange} />;

    const episodeCount = seasons.find(s => s.season === season)?.episode_count ?? 0;
    const hasUserTimecodes = (n: number) => userEpisodes.some(e => e.season === season && e.episode === n);

    return (
        <div className="flex items-center gap-2">
            <Select
                value={season != null ? String(season) : ""}
                onValueChange={value => onChange(Number(value), null)}>
                <SelectTrigger className="w-40" aria-label={i18n.t("season")}>
                    <SelectValue placeholder={i18n.t("season")} />
                </SelectTrigger>
                <SelectContent>
                    {seasons.map(s => <SelectItem key={s.season} value={String(s.season)}>
                        {i18n.t("season")} {s.season}
                        {s.release_date && <span className="text-muted-foreground">({s.release_date.slice(0, 4)})</span>}
                    </SelectItem>)}
                </SelectContent>
            </Select>
            <Select
                disabled={season == null || episodeCount === 0}
                value={episode != null ? String(episode) : ""}
                onValueChange={value => onChange(season, Number(value))}>
                <SelectTrigger className="w-32" aria-label={i18n.t("episode")}>
                    <SelectValue placeholder={i18n.t("episode")} />
                </SelectTrigger>
                <SelectContent>
                    {Array.from({ length: episodeCount }, (_, i) => i + 1).map(n => <SelectItem key={n} value={String(n)}>
                        {i18n.t("episode")} {n}
                        {hasUserTimecodes(n) && <span className="size-1.5 rounded-full bg-muted-foreground" title={i18n.t("yourTimecodes")} aria-label={i18n.t("yourTimecodes")} />}
                    </SelectItem>)}
                </SelectContent>
            </Select>
        </div>
    );
}

/**
 * Number fields of the season and episode, the change is applied when leaving the field.
 */
function ManualEpisode({ season, episode, onChange }: Pick<RootProps, "season" | "episode" | "onChange">) {
    const [seasonText, setSeasonText] = useState<string>(season != null ? String(season) : '');
    const [episodeText, setEpisodeText] = useState<string>(episode != null ? String(episode) : '');

    useEffect(() => setSeasonText(season != null ? String(season) : ''), [season]);
    useEffect(() => setEpisodeText(episode != null ? String(episode) : ''), [episode]);

    const parse = (value: string) => value === '' || !Number.isInteger(Number(value)) || Number(value) < 1 ? null : Number(value);
    const apply = () => {
        const newSeason = parse(seasonText);
        const newEpisode = parse(episodeText);
        if (newSeason !== season || newEpisode !== episode) onChange(newSeason, newEpisode);
    };

    return (
        <div className="flex items-center gap-2">
            <Input
                type="number"
                inputMode="numeric"
                min={1}
                placeholder={i18n.t("season")}
                aria-label={i18n.t("season")}
                className="w-20"
                value={seasonText}
                onChange={e => setSeasonText(e.target.value)}
                onBlur={apply} />
            <Input
                type="number"
                inputMode="numeric"
                min={1}
                placeholder={i18n.t("episode")}
                aria-label={i18n.t("episode")}
                className="w-20"
                value={episodeText}
                onChange={e => setEpisodeText(e.target.value)}
                onBlur={apply} />
        </div>
    );
}

/**
 * Season and episode only among the given episodes.
 */
function OnlyEpisodesSelect({ episodes, season, episode, onChange }: Pick<RootProps, "season" | "episode" | "onChange"> & {
    episodes: { season: number | null; episode: number | null }[];
}) {
    const valid = episodes.filter((e): e is { season: number; episode: number } => e.season != null && e.episode != null);
    const seasons = [...new Set(valid.map(e => e.season))].sort((a, b) => a - b);
    const seasonEpisodes = valid.filter(e => e.season === season).map(e => e.episode).sort((a, b) => a - b);

    return (
        <div className="flex items-center gap-2">
            <Select
                value={season != null ? String(season) : ""}
                onValueChange={value => onChange(Number(value), null)}>
                <SelectTrigger className="w-40" aria-label={i18n.t("season")}>
                    <SelectValue placeholder={i18n.t("season")} />
                </SelectTrigger>
                <SelectContent>
                    {seasons.map(s => <SelectItem key={s} value={String(s)}>
                        {i18n.t("season")} {s}
                    </SelectItem>)}
                </SelectContent>
            </Select>
            <Select
                disabled={season == null || seasonEpisodes.length === 0}
                value={episode != null ? String(episode) : ""}
                onValueChange={value => onChange(season, Number(value))}>
                <SelectTrigger className="w-32" aria-label={i18n.t("episode")}>
                    <SelectValue placeholder={i18n.t("episode")} />
                </SelectTrigger>
                <SelectContent>
                    {seasonEpisodes.map(n => <SelectItem key={n} value={String(n)}>
                        {i18n.t("episode")} {n}
                    </SelectItem>)}
                </SelectContent>
            </Select>
        </div>
    );
}
