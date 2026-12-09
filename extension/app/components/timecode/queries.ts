import { movieApi } from "@/api/movie";
import { timecodeApi } from "@/api/timecode";
import { EpisodeTimecode } from "@/types/timecode";

// Short cache: the page loads the data before a step and the step takes it from the cache; after a change it is invalidated
const FRESH = { staleTime: 30 * 1000 } as const;

/**
 * Seasons of a TV series th,e editor loads them in advance so the episode step opens already filled.
 */
export const tvSeasonsQuery = (movieId: number | null) => ({
    queryKey: ["tv-seasons", movieId],
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
        if (movieId == null) return [];
        const response = await movieApi.seasons(movieId);
        if (!response.success) throw new Error(String(response.error?.code ?? "unknownError"));
        return response.seasons ?? [];
    },
});

/**
 * Timecode with the movie data for the editor. The whole response is returned, so the error code can be handled.
 */
export const timecodeEditorQuery = (timecodeId: number) => ({
    ...FRESH,
    queryKey: ["timecode-editor", timecodeId],
    queryFn: () => timecodeApi.editor(timecodeId),
});

/**
 * Episodes of a TV series that already have the current user's timecodes.
 */
export const myEpisodesQuery = (movieId: number) => ({
    ...FRESH,
    queryKey: ["my-episode-timecodes", movieId],
    queryFn: async (): Promise<EpisodeTimecode[]> => {
        const response = await movieApi.myEpisodeTimecodes(movieId);
        return response.success ? response.timecodes ?? [] : [];
    },
});

/**
 * Episodes of the same TV series by the author of the timecode.
 */
export const authorEpisodesQuery = (timecodeId: number) => ({
    ...FRESH,
    queryKey: ["author-episode-timecodes", timecodeId],
    queryFn: async (): Promise<EpisodeTimecode[] | null> => {
        const response = await timecodeApi.editorEpisodes(timecodeId);
        return response.success ? response.timecodes : null;
    },
});

/**
 * Queries whose data changes after a timecode is saved or deleted.
 */
export const TIMECODE_CHANGED_KEYS = [
    ["timecode-editor"],
    ["my-episode-timecodes"],
    ["author-episode-timecodes"],
    ["user.timecodes.infinite"],
];
