import config from "config";
import i18n from "@/lib/i18n";
import { MovieType } from "@/enums/movie";

/**
 * URL of the movie page on the website: /movies/{slug} or /tv/{slug}.
 */
export const movieUrl = (movie: { type?: MovieType | null; slug?: string | null }): string =>
  `${config.baseUrl}/${movie.type === MovieType.TV ? "tv" : "movies"}/${movie.slug}`;

/**
 * Years of release: "2010" for movies, "2008–2013" or "2019 – still airing" for TV series (a TV series without the year of the last episode is still airing).
 */
export const formatYears = (
  type: MovieType,
  releaseYear: number | null | undefined,
  endYear?: number | null,
): string => {
  if (!releaseYear) return "N/A";
  if (type !== MovieType.TV) return String(releaseYear);
  if (!endYear) return `${releaseYear} – ${i18n.t("inProduction")}`;
  return endYear !== releaseYear ? `${releaseYear}–${endYear}` : String(releaseYear);
};
