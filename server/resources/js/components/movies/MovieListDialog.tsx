import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { MovieCard } from "@/types/movie";
import { moviePath } from "@/utils/movie";
import { Link } from "@inertiajs/react";
import { ReactNode } from "react";

interface Props<T extends MovieCard> {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: string;
    movies: T[];
    /** The line under the title of the movie */
    renderInfo: (movie: T) => ReactNode;
    /** Shown under the list: loading, error */
    children?: ReactNode;
}

/**
 * Small dialog with a list of movies, each one opens the page of the movie.
 */
export function MovieListDialog<T extends MovieCard>({ open, onOpenChange, title, movies, renderInfo, children }: Props<T>) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent aria-describedby={undefined}>
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                </DialogHeader>
                <div className="overflow-hidden -mx-6 -mb-6">
                    {/* Radix makes the content a table, which stretches with long titles instead of truncating them */}
                    <ScrollArea className="max-h-[60vh] [&>[data-slot=scroll-area-viewport]]:max-h-[60vh] [&>[data-slot=scroll-area-viewport]>div]:block!">
                        <div className="px-3 pb-3">
                            {movies.map(item => <Link
                                key={item.id}
                                href={moviePath(item)}
                                className="flex items-center gap-3 p-3 rounded-xl hover:bg-secondary duration-200 select-none">
                                <img
                                    className="w-10 h-14 shrink-0 object-cover rounded-md bg-accent"
                                    src={item.poster_url || "/images/not_found_poster.webp"}
                                    alt={item.title} />
                                <div className="flex flex-col min-w-0">
                                    <span className="text-sm text-foreground font-semibold truncate">{item.title}</span>
                                    <span className="text-xs text-muted-foreground font-medium">{renderInfo(item)}</span>
                                </div>
                            </Link>)}
                            {children}
                        </div>
                    </ScrollArea>
                </div>
            </DialogContent>
        </Dialog>
    );
}
