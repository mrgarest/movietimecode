import { request } from "./client";
import { ServerResponse } from "@/types/response";
import {
  EpisodeTimecodesResponse,
  TimecodeEditor,
  TimecodeResponse,
  UserTimecodesResponse,
} from "@/types/timecode";

/**
 * Timecode segments for playback.
 */
const get = (timecodeId: number) => request<TimecodeResponse>(`/timecodes/${timecodeId}`);

/**
 * Timecode with the movie data for the editor.
 */
const editor = (timecodeId: number) => request<TimecodeEditor>(`/timecodes/${timecodeId}/editor`);

/**
 * Other episodes of the same TV series by the author of the timecode.
 */
const editorEpisodes = (timecodeId: number) =>
  request<EpisodeTimecodesResponse>(`/timecodes/${timecodeId}/editor/episodes`);

/**
 * Saves changes to an existing timecode.
 * @param values Changed form values in the server format.
 */
const update = (timecodeId: number, values: object) =>
  request<ServerResponse>(`/timecodes/${timecodeId}/editor`, { method: "POST", body: values });

/**
 * Creates a timecode for the movie.
 * @param values Form values in the server format.
 */
const create = (movieId: number, values: object) =>
  request<ServerResponse>(`/movies/${movieId}/timecodes/editor/new`, { method: "POST", body: values });

/**
 * Deletes a timecode.
 */
const remove = (timecodeId: number) => request<ServerResponse>(`/timecodes/${timecodeId}`, { method: "DELETE" });

/**
 * Timecodes added by the current user, by pages.
 */
const mine = (page: number) => request<UserTimecodesResponse>("/user/timecodes", { query: { page } });

export const timecodeApi = {
  get,
  editor,
  editorEpisodes,
  update,
  create,
  remove,
  mine,
};
