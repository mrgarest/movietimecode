import { ServerResponse } from "./response";

/**
 * Movie or TV series.
 */
export type MovieType = 'movie' | 'tv';

export interface MovieSearchResponse extends ServerResponse {
    id: number;
    items: MovieSearchItem[] | null;
}
export interface MovieImportResponse extends ServerResponse {
    id: number;
    slug: string;
    type: MovieType;
    tmdb_id: number;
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

export interface MovieDetailResponse extends ServerResponse {
    id: number;
    slug: string;
    type: MovieType;
    tmdb_id: number | null;
    rating_imdb: string | null;
    title: string | null;
    original_title: string;
    overview: string | null;
    release: {
        hazard: boolean;
        release_date: string;
        // TV series: the date of the last episode of a finished series (null while it is still airing)
        end_date: string | null;
    } | null;
    productions: MovieCheckCompany[] | null;
    distributors: MovieCheckCompany[] | null;
    genres: MovieGenre[] | null;
    sanction_count: number | null;
    collection_sanctioned: boolean;
    recommendation: {
        risk_level: MovieRiskLevel;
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
    poster_url: string | null;
    backdrop_url: string | null;
    trailer: string | null;
    collection: {
        backdrop_url: string | null;
        movies: MovieCard[];
    } | null;
}

export interface MovieGenre {
    slug: string;
    name: string;
}

/**
 * Risk level of the recommendation: 0 green, 1 yellow, 2 red (MovieRecommendation::level() on the server).
 */
export type MovieRiskLevel = 0 | 1 | 2;

/**
 * Allowed release years in the filters (config movie.list_filters on the server).
 */
export interface MovieYearRange {
    min: number;
    max: number;
}

export type MovieListSort = 'added' | 'release_desc' | 'release_asc';

/**
 * Filters of the movie list with timecodes (the same as MovieListFilterData on the server).
 */
export interface MovieListFilters {
    genres: string[];
    risks: MovieRiskLevel[];
    year_from: number | null;
    year_to: number | null;
    rating: number | null;
    sort: MovieListSort;
    type: MovieType | null;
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
    release_year: number | null;
    title: string | null;
    original_title: string;
    poster_url: string | null;
}

export interface MovieLatestResponse extends ServerResponse {
    checked: MovieCard[] | null;
    timecodes: MovieCard[] | null;
}

export interface MovieCard {
    id: number;
    slug: string;
    type: MovieType;
    rating_imdb: number | null;
    release_year: number | null;
    // TV series: the year of the last episode of a finished series (null while it is still airing)
    end_year: number | null;
    title: string;
    poster_url: string | null;
    trailer: string | null;
}

export interface MovieListResponse extends ServerResponse {
    current_page: number;
    last_page: number;
    items: MovieCard[] | null;
}
