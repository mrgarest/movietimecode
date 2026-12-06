import { TFunction } from "i18next";
import { MovieType } from "@/types/movie";

/**
 * Path of the movie page: /movies/{slug} or /tv/{slug}.
 */
export const moviePath = (movie: { type?: MovieType | null; slug?: string | null }): string =>
    `/${movie.type === "tv" ? "tv" : "movies"}/${movie.slug}`;

/**
 * Years of release: "2010" for movies, "2008 – 2013" or "2019 – still airing" for TV series.
 * Short form for small places (cards): a TV series that is still airing is "2019–", as on IMDb.
 */
export const formatYears = (
    t: TFunction,
    type: MovieType,
    releaseYear: number | null | undefined,
    endYear?: number | null,
    short: boolean = false,
): string => {
    if (!releaseYear) return "N/A";
    if (type !== "tv") return String(releaseYear);
    if (!endYear) return short ? `${releaseYear}+` : `${releaseYear} – ${t("inProduction")}`;
    return endYear !== releaseYear ? `${releaseYear}–${endYear}` : String(releaseYear);
};
