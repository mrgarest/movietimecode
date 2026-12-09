import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/app/components/ui/button";
import i18n from "@/lib/i18n";
import EpisodeSelect from "./episode-select";
import MovieHeader, { HeaderMovie } from "./movie-header";
import { authorEpisodesQuery, myEpisodesQuery } from "./queries";

/**
 * Which episodes the step offers:
 * "all" - all episodes of the series, the ones with the user's timecodes are marked;
 * "author" - only the episodes of the author of the given timecode.
 */
export type EpisodeStepMode = { type: "all" } | { type: "author"; timecodeId: number };

interface RootProps {
    movie: HeaderMovie;
    movieId: number;
    mode: EpisodeStepMode;
    /** Preselected episode. */
    season: number | null;
    episode: number | null;
    /**
     * @param timecodeId The timecode of the chosen episode (the user's own, or the author's), null for a new one.
     */
    onSelected: (season: number, episode: number, timecodeId: number | null) => void;
};

/**
 * Step of a TV series before the editor: choosing the season and episode.
 * The page loads the episodes in advance (the same queries), so the step opens already filled.
 */
export default function EpisodeStep({ movie, movieId, mode, season, episode, onSelected }: RootProps) {
    const [selectedSeason, setSelectedSeason] = useState<number | null>(season);
    const [selectedEpisode, setSelectedEpisode] = useState<number | null>(episode);

    const myEpisodes = useQuery({ ...myEpisodesQuery(movieId), enabled: mode.type === "all" });
    const authorEpisodes = useQuery({
        ...authorEpisodesQuery(mode.type === "author" ? mode.timecodeId : 0),
        enabled: mode.type === "author",
    });

    // Episodes with timecodes, if the author's ones could not be loaded, all episodes are offered
    const onlyEpisodes = mode.type === "author" ? authorEpisodes.data ?? null : null;
    const episodesWithTimecodes = (mode.type === "author" ? onlyEpisodes : myEpisodes.data) ?? [];

    const canConfirm = selectedSeason != null && selectedSeason >= 0 && selectedEpisode != null && selectedEpisode >= 1;

    const handleConfirm = () => {
        if (!canConfirm) return;
        const existing = episodesWithTimecodes.find(t => t.season === selectedSeason && t.episode === selectedEpisode);
        onSelected(selectedSeason, selectedEpisode, existing?.id ?? null);
    };

    return (
        <>
            <MovieHeader movie={movie} />
            <div className="space-y-6">
                <div className="space-y-1">
                    <div className="text-lg font-bold text-foreground">{i18n.t("selectEpisode")}</div>
                    <div className="text-sm text-muted-foreground">{i18n.t("selectEpisodeDescription")}</div>
                </div>

                <EpisodeSelect
                    movieId={movieId}
                    season={selectedSeason}
                    episode={selectedEpisode}
                    userEpisodes={episodesWithTimecodes}
                    onlyEpisodes={onlyEpisodes}
                    onChange={(s, e) => {
                        setSelectedSeason(s);
                        setSelectedEpisode(e);
                    }} />

                <Button type="button" disabled={!canConfirm} onClick={handleConfirm}>
                    {i18n.t("next")}
                </Button>
            </div>
        </>
    );
}
