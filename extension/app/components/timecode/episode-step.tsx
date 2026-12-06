import { useState } from "react";
import { Button } from "@/app/components/ui/button";
import EpisodeSelect from "@/app/components/timecode/episode-select";
import i18n from "@/lib/i18n";

interface RootProps {
    movieId: number | null;
    season: number | null;
    episode: number | null;
    userEpisodes: { season: number | null; episode: number | null }[];
    onlyEpisodes?: { season: number | null; episode: number | null }[] | null;
    onConfirm: (season: number, episode: number) => void;
};

/**
 * Separate step of the editor for a TV series: choosing the season and episode.
 */
export default function EpisodeStep({ movieId, season, episode, userEpisodes, onlyEpisodes = null, onConfirm }: RootProps) {
    const [selectedSeason, setSelectedSeason] = useState<number | null>(season);
    const [selectedEpisode, setSelectedEpisode] = useState<number | null>(episode);

    const canConfirm = selectedSeason != null && selectedSeason >= 0 && selectedEpisode != null && selectedEpisode >= 1;

    return (
        <div className="space-y-6">
            <div className="space-y-1">
                <div className="text-lg font-bold text-foreground">{i18n.t("selectEpisode")}</div>
                <div className="text-sm text-muted-foreground">{i18n.t("selectEpisodeDescription")}</div>
            </div>

            <EpisodeSelect
                movieId={movieId}
                season={selectedSeason}
                episode={selectedEpisode}
                userEpisodes={userEpisodes}
                onlyEpisodes={onlyEpisodes}
                onChange={(s, e) => {
                    setSelectedSeason(s);
                    setSelectedEpisode(e);
                }} />

            <Button
                type="button"
                disabled={!canConfirm}
                onClick={() => canConfirm && onConfirm(selectedSeason!, selectedEpisode!)}>
                {i18n.t("next")}
            </Button>
        </div>
    );
}
