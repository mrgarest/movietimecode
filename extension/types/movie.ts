import { ServerResponse } from "./response";
import { MovieType } from "@/enums/movie";

export interface MovieSearchResponse extends ServerResponse {
  id: number;
  items: MovieSearchItem[] | null;
}

export interface MovieSearchItem {
  id?: number | null;
  slug?: string | null;
  type: MovieType;
  tmdb_id: number;
  timecode_id?: number | null;
  release_year: number | null;
  end_year?: number | null;
  title: string | null;
  original_title: string;
  poster_url: string | null;
}

export interface MovieImportResponse extends ServerResponse {
  id: number;
  slug: string;
  type: MovieType;
  tmdb_id: number;
}

export interface MovieCheckResponse extends ServerResponse {
  id: number;
  slug: string;
  type: MovieType;
  release: {
    hazard: boolean;
    release_date: string;
    // TV series: the date of the last episode of a finished series (null while it is still airing)
    end_date: string | null;
  } | null;
  productions: MovieCheckCompany[] | null;
  distributors: MovieCheckCompany[] | null;
  segments_count: number | null;
  sanction_count: number | null;
  collection_sanctioned?: boolean;
  recommendation: {
    risk_level: 0 | 1 | 2;
    message: string;
  } | null;
  imdb: {
    id: string;
    content_ratings: ImdbContentRating[] | null;
  } | null;
  aznude: {
    is_nude: boolean;
    url: string;
  } | null;
}

export interface MovieCheckCompany {
  id: number;
  hazard_level: number;
  name: string;
}

export interface ImdbContentRating {
  content_id: number;
  level: number;
}

export interface MovieSearchTimecodesResponse extends ServerResponse {
  id: number;
  type: MovieType;
  release_year: number | null;
  end_year: number | null;
  title: string | null;
  original_title: string;
  poster_url: string | null;
}
