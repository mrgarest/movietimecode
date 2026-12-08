import { request } from "./client";
import { MovieType } from "@/enums/movie";
import { ServerResponse } from "@/types/response";
import {
  MovieCheckResponse,
  MovieImportResponse,
  MovieSearchItem,
  MovieSearchResponse,
  MovieSearchTimecodesResponse,
} from "@/types/movie";
import { EpisodeTimecodesResponse, TimecodeAuthorsResponse, TvSeasonsResponse } from "@/types/timecode";

export interface SanctionReport {
  movie_id: number;
  device_token: string;
  username: string;
  occurred_at: string;
  type: number;
  reason: number;
  comment?: string;
}

/**
 * Movie search in the database.
 * @param year Release year.
 */
const search = (query: string, page: number, year: number | null) =>
  request<MovieSearchResponse>("/movies/search", {
    query: { q: query, page, with: "timecodeId", year },
  });

/**
 * Imports a movie from TMDB into the database.
 */
const importFromTmdb = (tmdbId: number, type: MovieType) =>
  request<MovieImportResponse>(`/movies/tmdb/${tmdbId}/import`, {
    method: "POST",
    query: { type },
  });

/**
 * Returns the movie ID: a movie from the TMDB search that is not in the database yet is imported first.
 * The ID and slug are written to the movie object, so the import runs once.
 * @returns The movie ID, or null if the import failed.
 */
const resolveId = async (movie: MovieSearchItem): Promise<number | null> => {
  if (movie.id) return movie.id;

  const response = await importFromTmdb(movie.tmdb_id, movie.type);
  if (!response.success) return null;

  movie.id = response.id;
  movie.slug = response.slug;
  return response.id;
};

/**
 * Movie check: studios, distributors, sanctions, content ratings.
 */
const check = (movieId: number) => request<MovieCheckResponse>(`/movies/${movieId}/check`);

/**
 * Seasons of a TV series.
 */
const seasons = (movieId: number) => request<TvSeasonsResponse>(`/movies/${movieId}/seasons`);

/**
 * Search for a movie that has timecodes, by the title from the site.
 */
const searchWithTimecodes = (title: string, year: number | null) =>
  request<MovieSearchTimecodesResponse>("/movies/timecodes/search", {
    // The server decodes the title once more (urldecode)
    query: { q: encodeURIComponent(title.trim()), year },
  });

/**
 * Authors of the movie's timecodes.
 */
const timecodeAuthors = (movieId: number) =>
  request<TimecodeAuthorsResponse>(`/movies/${movieId}/timecodes/authors`);

/**
 * Episodes of a TV series that already have the current user's timecodes.
 */
const myEpisodeTimecodes = (movieId: number) =>
  request<EpisodeTimecodesResponse>(`/movies/${movieId}/timecodes/my`);

/**
 * Report of a sanction on a streamer for a movie.
 */
const reportSanction = (report: SanctionReport) =>
  request<ServerResponse>("/movies/sanctions", { method: "POST", body: report });

export const movieApi = {
  search,
  importFromTmdb,
  resolveId,
  check,
  seasons,
  searchWithTimecodes,
  timecodeAuthors,
  myEpisodeTimecodes,
  reportSanction,
};
