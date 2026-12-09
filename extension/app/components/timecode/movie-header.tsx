import { Button } from "@/app/components/ui/button";
import { MovieSearchItem } from "@/types/movie";
import { TimecodeEditor } from "@/types/timecode";
import i18n from "@/lib/i18n";

export interface HeaderMovie {
    releaseYear: number | null;
    title: string | null;
    originalTitle: string;
    posterUrl: string | null;
}

/**
 * Header data of a movie from the search.
 */
export const headerFromSearch = (movie: MovieSearchItem): HeaderMovie => ({
    releaseYear: movie.release_year,
    title: movie.title,
    originalTitle: movie.original_title,
    posterUrl: movie.poster_url,
});

/**
 * Header data of the movie of a timecode loaded for the editor.
 */
export const headerFromTimecode = (timecode: TimecodeEditor): HeaderMovie => ({
    releaseYear: timecode.release_year,
    title: timecode.title,
    originalTitle: timecode.original_title,
    posterUrl: timecode.poster_url,
});

interface RootProps {
    movie: HeaderMovie;
    /** The chosen episode of a TV series, shown with the button to change it. */
    episode?: { season: number; episode: number } | null;
    onChangeEpisode?: () => void;
    /** Error about the episode, e.g. timecodes for it already exist. */
    episodeError?: string;
}

/**
 * Poster and title of the movie above the episode step and the editor.
 */
export default function MovieHeader({ movie, episode = null, onChangeEpisode, episodeError }: RootProps) {
    return (
        <>
            <div className="flex items-center gap-4">
                {movie.posterUrl != null && <img
                    className="w-16 rounded-md select-none pointer-events-none border border-input"
                    src={movie.posterUrl} />}
                <div className="space-y-1">
                    <div>
                        <span className="text-2xl font-bold">{movie.title || movie.originalTitle}</span><span className="text-xs text-muted-foreground pt-1.5 pl-2">({movie.releaseYear})</span>
                    </div>
                    {movie.title != null && <div className="text-xs text-muted-foreground font-medium">{movie.originalTitle}</div>}
                    {episode && <div className="flex items-center gap-1 pt-1">
                        <span className="text-sm font-medium">{i18n.t("seasonEpisode", episode)}</span>
                        {onChangeEpisode && <Button type="button" variant="link" size="sm" className="h-auto px-1.5 py-0" onClick={onChangeEpisode}>
                            {i18n.t("change")}
                        </Button>}
                    </div>}
                </div>
            </div>
            {episodeError && <p className="text-destructive text-sm">{episodeError}</p>}
            <hr />
        </>
    );
}
