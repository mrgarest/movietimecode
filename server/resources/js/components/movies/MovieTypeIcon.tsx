import { useTranslation } from "react-i18next";
import { Film, Tv } from "lucide-react";
import { MovieType } from "@/types/movie";

/**
 * Icon before the title in search results: movie or TV series.
 * The parent centers it: "flex items-center".
 */
export function MovieTypeIcon({ type }: { type: MovieType }) {
    const { t } = useTranslation();
    const Icon = type === 'tv' ? Tv : Film;
    const label = t(type === 'tv' ? 'tvSeries' : 'movie');

    return <span title={label} aria-label={label} className="flex shrink-0">
        <Icon className="block size-3" strokeWidth={2.25} />
    </span>;
}
