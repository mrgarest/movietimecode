import { ServerResponse } from "./response";
import { MovieType } from "@/enums/movie";

export interface TimecodeAuthorsResponse extends ServerResponse {
  authors: TimecodeAuthor[] | null;
}

export interface TimecodeAuthor {
  user: {
    id: number;
    username: string;
  };
  timecode: {
    id: number;
    duration: number;
    like_count?: number;
    dislike_count?: number;
    used_count?: number;
    segment_count: number;
    // Episode of a TV series (null for movies)
    season?: number | null;
    episode?: number | null;
  };
}

export interface TimecodeEpisode {
  season: number;
  episode: number;
  authors_count: number;
}

export interface TimecodeEpisodesResponse extends ServerResponse {
  episodes: TimecodeEpisode[] | null;
}

/** Episodes of a TV series that already have the user's (or the author's) timecodes. */
export interface EpisodeTimecode {
  id: number;
  season: number | null;
  episode: number | null;
}

export interface EpisodeTimecodesResponse extends ServerResponse {
  timecodes: EpisodeTimecode[] | null;
}

export interface TimecodeResponse extends ServerResponse {
  id: number;
  movie_id: number;
  content_classifications: number[] | null;
  segments: TimecodeSegment[] | null;
}

export interface TimecodeSegment {
  id: number;
  tag_id: number;
  action_id?: number | null;
  start_time: number;
  end_time: number;
  description?: string | null;
}

export interface TimecodeEditor extends ServerResponse {
  id: number;
  movie_id: number;
  type: MovieType;
  // Episode of a TV series (null for movies)
  season: number | null;
  episode: number | null;
  duration: number;
  release_year: number | null;
  title: string | null;
  original_title: string;
  poster_url: string | null;
  content_classifications: number[] | null;
  segments: TimecodeSegment[] | null;
}

/**
 * A timecode added by the current user, as listed on the user page.
 */
export interface UserTimecode {
  id: number;
  movie: {
    id: number;
    slug: string;
    type: MovieType;
    release_year: number | null;
    title: string | null;
    poster_url: string | null;
  };
  // Episode of a TV series (null for movies and grouped TV series)
  season: number | null;
  episode: number | null;
  // A TV series is grouped: the timecodes of all its episodes (the sums are in segments_count and used_count)
  episodes?: UserTimecodeEpisode[];
  segments_count: number;
  used_count: number;
  created_at: number;
  updated_at: number | null;
}

export interface UserTimecodeEpisode {
  id: number;
  season: number | null;
  episode: number | null;
  is_deleted: boolean;
  segments_count: number;
  used_count: number;
  created_at: number;
}

export interface UserTimecodesResponse extends ServerResponse {
  timecodes?: UserTimecode[];
}

// Seasons of a TV series (choosing the episode in the editor), 0 - specials
export interface TvSeason {
  season: number;
  episode_count: number;
  release_date: string | null;
}

export interface TvSeasonsResponse extends ServerResponse {
  seasons: TvSeason[] | null;
}
