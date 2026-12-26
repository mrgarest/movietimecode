import { MovieListDialog } from "@/components/movies/MovieListDialog";
import { Spinner } from "@/components/ui/spinner";
import { MovieCard } from "@/types/movie";
import { ServerResponse } from "@/types/response";
import { fetchApi } from "@/utils/fetch";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useInView } from "react-intersection-observer";

interface Studio {
    id: number;
    name: string;
    sanctions_count: number;
}

interface StudiosResponse extends ServerResponse {
    current_page: number;
    last_page: number;
    studios: Studio[];
}

interface StudioMoviesResponse extends ServerResponse {
    movies: (MovieCard & { sanctions_count: number })[];
}

/**
 * Studios with bans and strikes for at least two different movies, the most sanctioned first.
 */
export function SanctionStudios() {
    const { t } = useTranslation();
    const { ref, inView } = useInView();
    const [selected, setSelected] = useState<Studio | null>(null);
    const [isOpen, setOpen] = useState(false);
    const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading, isError } = useInfiniteQuery({
        queryKey: ["dashboard.movies.sanctions.studios"],
        queryFn: ({ pageParam }) => fetchApi<StudiosResponse>(`/api/dashboard/movies/sanctions/studios?page=${pageParam}`),
        initialPageParam: 1,
        getNextPageParam: (pagination) => pagination.current_page < pagination.last_page
            ? pagination.current_page + 1
            : undefined,
    });
    const studios = data?.pages.flatMap((page) => page.studios) ?? [];

    useEffect(() => {
        if (inView && hasNextPage && !isFetchingNextPage) fetchNextPage();
    }, [inView, hasNextPage, isFetchingNextPage, fetchNextPage]);

    return (
        <div className="pt-2">
            {studios.map((studio, index) => (
                <button
                    key={studio.id}
                    type="button"
                    onClick={() => { setSelected(studio); setOpen(true); }}
                    className="flex w-full items-center gap-1 py-2.5 border-b border-border last-of-type:border-0 text-left cursor-pointer duration-200 hover:opacity-70">
                    <span className="min-w-5 shrink-0 text-xs text-muted-foreground tabular-nums">{index + 1}</span>
                    <div className="flex-1 min-w-0 text-base font-semibold break-words">{studio.name}</div>
                    <div className="shrink-0 pl-3 text-lg font-semibold leading-tight tabular-nums">
                        {studio.sanctions_count} <span className="text-xs font-normal text-muted-foreground">{t("bans", { count: studio.sanctions_count })}</span>
                    </div>
                </button>
            ))}
            {(isError || (data && studios.length === 0)) && (
                <div className="py-8 text-center text-sm text-muted-foreground">{t(isError ? "dataLoadFailed" : "nothingYet")}</div>
            )}
            <div ref={ref} className="py-8 flex justify-center">
                {(isLoading || isFetchingNextPage) && <Spinner />}
            </div>
            {selected && <StudioMoviesDialog studio={selected} open={isOpen} onOpenChange={setOpen} />}
        </div>
    );
}

const StudioMoviesDialog = ({ studio, open, onOpenChange }: { studio: Studio, open: boolean, onOpenChange: (open: boolean) => void }) => {
    const { t } = useTranslation();
    const { data, isLoading, isError } = useQuery({
        queryKey: ["dashboard.movies.sanctions.studios.movies", studio.id],
        queryFn: () => fetchApi<StudioMoviesResponse>(`/api/dashboard/movies/sanctions/studios/${studio.id}/movies`),
    });

    return (
        <MovieListDialog
            open={open}
            onOpenChange={onOpenChange}
            title={studio.name}
            movies={data?.movies ?? []}
            renderInfo={(movie) => <>{movie.release_year} · {movie.sanctions_count} {t("bans", { count: movie.sanctions_count })}</>}>
            {isLoading && <div className="py-8 flex justify-center"><Spinner /></div>}
            {isError && <div className="py-8 text-center text-sm text-muted-foreground">{t("dataLoadFailed")}</div>}
        </MovieListDialog>
    );
};
