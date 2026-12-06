import { Film, Tv } from "lucide-react";
import { MovieType } from "@/enums/movie";
import i18n from "@/lib/i18n";

/**
 * Icon before the title in search results on sites: movie or TV series.
 * The parent centers it: "flex items-center".
 */
export function MovieTypeIcon({ type }: { type: MovieType }) {
    const Icon = type === MovieType.TV ? Tv : Film;
    const label = i18n.t(type === MovieType.TV ? "tvSeries" : "movie");

    return <span title={label} aria-label={label} className="mt:flex mt:shrink-0">
        <Icon className="mt:block mt:size-3" strokeWidth={2.25} />
    </span>;
}
