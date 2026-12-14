import { useLocation } from "react-router-dom";
import NotFound from "./not-found";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/app/components/ui/button";
import { cn } from "@/lib/utils";
import { MovieSearchItem } from "@/types/movie";
import { MovieType } from "@/enums/movie";
import { movieApi } from "@/api/movie";
import { Footer } from "@/app/components/footer";
import { account } from "@/utils/account";
import i18n from "@/lib/i18n";
import TimecodeEditor, { EditorEpisode, EditorTarget } from "@/app/components/timecode/editor";
import SearchMoviePage from "@/app/components/timecode/search-movie";
import EpisodeStep, { EpisodeStepMode } from "@/app/components/timecode/episode-step";
import { HeaderMovie, headerFromSearch, headerFromTimecode } from "@/app/components/timecode/movie-header";
import { authorEpisodesQuery, myEpisodesQuery, timecodeEditorQuery, tvSeasonsQuery } from "@/app/components/timecode/queries";

// Steps of the page: a TV series goes search -> episode -> editor, a movie search -> editor
type Step = "auth" | "search" | "episode" | "editor";

interface EpisodeStepState {
    key: number;
    movie: HeaderMovie;
    movieId: number;
    season: number | null;
    episode: number | null;
}

/**
 * Whether the editor already has this target open.
 */
const isSameTarget = (a: EditorTarget, b: EditorTarget): boolean => {
    if (a.type === "existing" || b.type === "existing") {
        return a.type === "existing" && b.type === "existing" && a.timecodeId === b.timecodeId;
    }
    return a.movieId === b.movieId && a.episode?.season === b.episode?.season && a.episode?.episode === b.episode?.episode;
};

export default function TimecodePage() {
    const queryClient = useQueryClient();
    const [isLoading, setLoading] = useState<boolean>(true);
    const [finalMessage, setFinalMessage] = useState<string | null>(null);
    const [isHideContent, setHideContent] = useState<boolean>(true);
    const [step, setStep] = useState<Step>("auth");
    const [episodeStep, setEpisodeStep] = useState<EpisodeStepState | null>(null);
    // The editor stays open (hidden) while another episode is chosen, so its unsaved changes are kept
    const [editor, setEditor] = useState<{ key: number; target: EditorTarget } | null>(null);
    const [isEditorDirty, setEditorDirty] = useState<boolean>(false);
    // Loading of the page's own steps; separate, so that the search turning its loading off does not hide it
    const [isStepLoading, setStepLoading] = useState<boolean>(false);

    // Extracts parameters from URL
    const location = useLocation();
    const searchParams = new URLSearchParams(location.search);
    const timecodeId = Number(searchParams.get("id")) || null;
    const query = searchParams.get("q");
    const year = searchParams.get("y");
    const movieId = searchParams.get("movie_id");
    // Open a timecode of a TV series with the choice of the episode:
    // "1" - all episodes (the user's own are marked), "author" - only the episodes of the timecode author
    const selectEpisodeParam = searchParams.get("select_episode");
    const [episodeMode] = useState<EpisodeStepMode>(
        selectEpisodeParam === "author" && timecodeId ? { type: "author", timecodeId } : { type: "all" }
    );

    /**
     * Opens the editor for the target; the editor of the previous target is closed.
     */
    const openEditor = (target: EditorTarget) => {
        setEditor({ key: Date.now(), target });
        setEditorDirty(false);
        setStep("editor");
    };

    /**
     * Opens the episode step of a TV series. Its data is loaded first, so the step opens already filled.
     */
    const openEpisodeStep = async (state: Omit<EpisodeStepState, "key">) => {
        setStepLoading(true);
        await Promise.all([
            // Errors are shown by the step itself
            queryClient.query(tvSeasonsQuery(state.movieId)).catch(() => {}),
            episodeMode.type === "author"
                ? queryClient.query(authorEpisodesQuery(episodeMode.timecodeId)).catch(() => {})
                : queryClient.query(myEpisodesQuery(state.movieId)).catch(() => {}),
        ]);
        setEpisodeStep({ ...state, key: Date.now() });
        setStep("episode");
        setStepLoading(false);
    };

    /**
     * Checks authorization and opens the first step.
     */
    const init = async () => {
        try {
            if (!await account.get()) return;

            if (!timecodeId) {
                setStep("search");
                return;
            }

            // A timecode of a TV series opens with the choice of the episode, if asked
            if (selectEpisodeParam) {
                const timecode = await queryClient.query(timecodeEditorQuery(timecodeId));
                if (timecode.success && timecode.type === MovieType.TV) {
                    await openEpisodeStep({
                        movie: headerFromTimecode(timecode),
                        movieId: timecode.movie_id,
                        season: timecode.season,
                        episode: timecode.episode,
                    });
                    return;
                }
            }
            openEditor({ type: "existing", timecodeId });
        } catch (e) {
            if (import.meta.env.DEV) console.error(e);
        } finally {
            setHideContent(false);
            setLoading(false);
        }
    };

    useEffect(() => {
        // Removes parameters from URL
        window.history.replaceState(null, "", window.location.href.split("?")[0]);
        init();
    }, []);

    /**
     * Logs in via the site and goes on with the editor.
     */
    const handleLogIn = async () => {
        if (!await account.login()) return;
        setLoading(true);
        await init();
    };

    /**
     * The movie chosen in the search: a TV series goes to the choice of the episode, a movie to the editor.
     */
    const handleSelectedMovie = async (movie: MovieSearchItem) => {
        if (movie.type === MovieType.TV) {
            // The series is imported right away to load its seasons
            setStepLoading(true);
            setStep("episode");
            const id = await movieApi.resolveId(movie);
            if (!id) {
                setStepLoading(false);
                setFinalMessage(i18n.t("filmNotFound"));
                return;
            }
            await openEpisodeStep({ movie: headerFromSearch(movie), movieId: id, season: null, episode: null });
            return;
        }

        openEditor(movie.timecode_id
            ? { type: "existing", timecodeId: movie.timecode_id }
            : {
                type: "new",
                movie: headerFromSearch(movie),
                movieType: movie.type,
                movieId: movie.id ?? null,
                searchItem: movie,
                episode: null,
            });
    };

    /**
     * The episode chosen: its timecode is opened, or a new one for the episode.
     * Unsaved changes of the open editor are lost only after a confirmation.
     */
    const handleEpisodeSelected = (season: number, episode: number, episodeTimecodeId: number | null) => {
        if (!episodeStep) return;
        const target: EditorTarget = episodeTimecodeId
            ? { type: "existing", timecodeId: episodeTimecodeId }
            : {
                type: "new",
                movie: episodeStep.movie,
                movieType: MovieType.TV,
                movieId: episodeStep.movieId,
                searchItem: null,
                episode: { season, episode },
            };

        if (editor && isSameTarget(editor.target, target)) {
            setStep("editor");
            return;
        }
        if (editor && isEditorDirty && !window.confirm(i18n.t("unsavedChangesWillBeLost"))) return;
        openEditor(target);
    };

    /**
     * The button to choose another episode in the editor.
     */
    const handleChangeEpisode = (current: EditorEpisode) => {
        openEpisodeStep(current);
    };

    if (!query && !timecodeId) {
        return <NotFound />
    }

    // Displaying the final message
    if (finalMessage != null) {
        return (<div className="min-h-screen flex items-center justify-center"><div className="text-2xl text-foreground font-medium text-center p-4">{finalMessage}</div></div>);
    }

    return (
        <>
            <div className={cn("max-w-160 mx-auto w-full pt-8 gap-8 min-h-screen space-y-8", isHideContent && 'hidden')}>
                {step == "auth" && <div className="space-y-4 text-center">
                    <div className="text-2xl text-foreground font-bold">{i18n.t("authorizationRequired")}</div>
                    <div className="text-base text-foreground">{i18n.t("authorizationRequiredDescription")}</div>
                    <Button onClick={handleLogIn}>{i18n.t("login")}</Button>
                </div>}
                {step == "search" && query && <SearchMoviePage
                    query={query}
                    year={Number(year) || null}
                    movieId={Number(movieId) || null}
                    onSelected={handleSelectedMovie}
                    onMessage={setFinalMessage}
                    onHideContent={setHideContent}
                    onLoading={setLoading} />
                }
                {step == "episode" && episodeStep && <EpisodeStep
                    key={episodeStep.key}
                    movie={episodeStep.movie}
                    movieId={episodeStep.movieId}
                    mode={episodeMode}
                    season={episodeStep.season}
                    episode={episodeStep.episode}
                    onSelected={handleEpisodeSelected} />
                }
                {editor && <div className={cn("space-y-8", step != "editor" && "hidden")}>
                    <TimecodeEditor
                        key={editor.key}
                        target={editor.target}
                        onChangeEpisode={handleChangeEpisode}
                        onDirtyChange={setEditorDirty}
                        onMessage={setFinalMessage}
                        onLoading={setLoading} />
                </div>}
                <Footer />
            </div>
            {(isLoading || isStepLoading) && <div className={cn("fixed top-0 left-0 right-0 bottom-0 z-50 flex items-center justify-center pointer-events-auto overflow-hidden", !isHideContent && "bg-black/50")}>
                <div role="status">
                    <svg aria-hidden="true" className="size-18 text-gray-800 animate-spin fill-white" viewBox="0 0 100 101"
                        fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path
                            d="M100 50.5908C100 78.2051 77.6142 100.591 50 100.591C22.3858 100.591 0 78.2051 0 50.5908C0 22.9766 22.3858 0.59082 50 0.59082C77.6142 0.59082 100 22.9766 100 50.5908ZM9.08144 50.5908C9.08144 73.1895 27.4013 91.5094 50 91.5094C72.5987 91.5094 90.9186 73.1895 90.9186 50.5908C90.9186 27.9921 72.5987 9.67226 50 9.67226C27.4013 9.67226 9.08144 27.9921 9.08144 50.5908Z"
                            fill="currentColor" />
                        <path
                            d="M93.9676 39.0409C96.393 38.4038 97.8624 35.9116 97.0079 33.5539C95.2932 28.8227 92.871 24.3692 89.8167 20.348C85.8452 15.1192 80.8826 10.7238 75.2124 7.41289C69.5422 4.10194 63.2754 1.94025 56.7698 1.05124C51.7666 0.367541 46.6976 0.446843 41.7345 1.27873C39.2613 1.69328 37.813 4.19778 38.4501 6.62326C39.0873 9.04874 41.5694 10.4717 44.0505 10.1071C47.8511 9.54855 51.7191 9.52689 55.5402 10.0491C60.8642 10.7766 65.9928 12.5457 70.6331 15.2552C75.2735 17.9648 79.3347 21.5619 82.5849 25.841C84.9175 28.9121 86.7997 32.2913 88.1811 35.8758C89.083 38.2158 91.5421 39.6781 93.9676 39.0409Z"
                            fill="currentFill" />
                    </svg>
                    <span className="sr-only">Loading...</span>
                </div>
            </div>}
        </>
    );
}