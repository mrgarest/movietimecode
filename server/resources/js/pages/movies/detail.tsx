import { ImdbContentRating, MovieCard, MovieCheckCompany, MovieDetailResponse } from "@/types/movie";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";
import { ImdbContentRatingId } from "@/enums/imdb";
import { DateTime } from "luxon";
import NotFoundPage from "../not-found";
import MovieTimecode from "@/components/movies/MovieTimecode";
import { MetaTag } from "@/components/MetaTag";
import { MovieJsonLd } from "@/components/movies/MovieJsonLd";
import { LegalAgeLink } from "@/components/LegalAgeLink";
import { TrailerModal, useTrailerModal } from "@/components/TrailerModal";
import { PlayButton } from "@/components/PlayButton";
import { Link } from "@inertiajs/react";
import { formatYears, moviePath } from "@/utils/movie";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ChevronRight, Flag } from "lucide-react";
import { useState } from "react";
import MovieSanctionAddForm from "@/components/movies/MovieSanctionAddForm";
import { SpinnerFullScreen } from "@/components/ui/spinner";
import toast from "react-hot-toast";

interface Props {
    movie: MovieDetailResponse
}

export default function MovieDetailPage({ movie }: Props) {
    const { i18n, t } = useTranslation();
    const { open: trailerOpen, openTrailer, closeTrailer } = useTrailerModal();
    const [sanctionReportOpen, setSanctionReportOpen] = useState(false);

    if (!movie) return <NotFoundPage />;

    return (<>
        <MetaTag
            noSiteName
            title={t(movie.type === 'tv' ? 'seoTitleTv' : 'seoTitleMovie', {
                title: `${movie.title ?? movie.original_title}${movie.release?.release_date ? ` (${DateTime.fromISO(movie.release.release_date).year})` : ''}`
            })}
            description={t(movie.type === 'tv' ? 'seoDescriptionTv' : 'seoDescriptionMovie', {
                title: movie.title ?? movie.original_title,
                year: movie.release?.release_date ? ` (${DateTime.fromISO(movie.release.release_date).year})` : ''
            })}
            image={movie.poster_url || undefined}
        />
        <MovieJsonLd movie={movie} />
        <div className="space-y-6">
            <div className="w-full max-w-228 mx-auto px-4">
                <div className="flex flex-col md:flex-row gap-6">
                    <div className="max-md:hidden relative max-w-80 min-w-80 rounded-xl border border-border/50 bg-secondary overflow-hidden">
                        <img
                            className="w-full h-full object-cover"
                            src={movie.poster_url || "/images/not_found_poster.webp"}
                            alt={movie.title || "poster"}
                        />
                        {movie.trailer && <PlayButton className="absolute bottom-3 right-3" onClick={openTrailer} />}
                    </div>
                    <div className="md:hidden relative rounded-xl border border-border/50 overflow-hidden">
                        <img
                            className="w-full h-44 sm:h-64 object-cover"
                            src={movie.backdrop_url || "/images/not_found_poster.webp"}
                            alt={movie.title || "poster"}
                        />
                        <div className="absolute top-0 left-0 right-0 bottom-0 bg-black/60 z-1" />
                        {/* The title for mobile: the h1 is the desktop one below, so the page has one h1 */}
                    <div className="absolute left-0 right-0 bottom-0 p-4 z-2 flex items-end justify-between">
                            <div>
                                <div role="heading" aria-level={1} className="text-lg sm:text-2xl text-white font-bold leading-snug">{movie.title ? movie.title : movie.original_title}</div>
                                {movie.title != null && <div className="text-xs sm:text-sm text-white/70 font-bold leading-snug">{movie.original_title}</div>}
                            </div>
                            {movie.trailer && <PlayButton className="shrink-0 ml-3" onClick={openTrailer} />}
                        </div>
                    </div>
                    <div className="space-y-4">
                        <div className="py-1 max-md:hidden">
                            <h1 className="text-2xl text-foreground font-bold">{movie.title ? movie.title : movie.original_title}</h1>
                            {movie.title != null && <div className="text-sm text-muted-foreground font-medium">{movie.original_title}</div>}
                        </div>

                        <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                            {movie.rating_imdb && <>
                                <div>IMDb</div>
                                <div>{movie.rating_imdb}</div>
                            </>}

                            {movie.type === 'tv' ? <>
                                <div>{t("releaseYears")}</div>
                                <div className={cn(movie.release?.hazard == true && "text-destructive")}>
                                    {formatYears(
                                        t,
                                        movie.type,
                                        movie.release?.release_date ? DateTime.fromISO(movie.release.release_date).year : null,
                                        movie.release?.end_date ? DateTime.fromISO(movie.release.end_date).year : null
                                    )}
                                </div>
                            </> : <>
                                <div>{t("releaseDate")}</div>
                                <div className={cn(movie.release?.hazard == true && "text-destructive")}>
                                    {movie.release?.release_date
                                        ? DateTime.fromISO(movie.release.release_date)
                                            .setLocale(i18n.language)
                                            .toFormat('d MMMM yyyy')
                                        : 'N/A'}
                                </div>
                            </>}

                            <MovieCompany text={t("production")} companies={movie.productions} />
                            <MovieCompany text={t("distributors")} companies={movie.distributors} />

                            {movie.sanction_count != null && movie.sanction_count > 0 ? <>
                                <div>{t('sanctionCount')}</div>
                                <div className="text-destructive font-medium">{movie.sanction_count}</div>
                            </> : movie.collection_sanctioned && <>
                                <div>{t('sanctionCount')}</div>
                                <div className="text-yellow-500">{t('collectionSanctioned')}</div>
                            </>}

                            {movie.aznude?.is_nude && <>
                                <div>AZNude</div>
                                <div>
                                    <LegalAgeLink
                                        href={movie.aznude.url}
                                        className="text-sm text-yellow-500 duration-300 hover:opacity-60 cursor-pointer">{t(movie.type === 'tv' ? 'nudityWarningTv' : 'nudityWarning')}</LegalAgeLink>
                                </div>
                            </>}
                        </div>

                        {movie.recommendation && <>
                            <div className="border-t border-border" />
                            <div className="space-y-1.5">
                                <h2 className="text-lg font-bold">{t('recommendation')}</h2>
                                <div className={cn("text-sm leading-normal",
                                    movie.recommendation.risk_level === 2 && "text-destructive",
                                    movie.recommendation.risk_level === 1 && "text-yellow-500",
                                )}>{movie.recommendation.message}</div>
                            </div>
                        </>}

                        {movie.imdb?.content_ratings && <>
                            <div className="border-t border-border" />
                            <div className="space-y-1.5">
                                <h2 className="text-lg font-bold">{t('imdbContentRating')}</h2>
                                <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                                    <ContentRating
                                        id={movie.imdb.id}
                                        contentId={ImdbContentRatingId.nudity}
                                        contentRatings={movie.imdb.content_ratings} />
                                    <ContentRating
                                        id={movie.imdb.id}
                                        contentId={ImdbContentRatingId.violence}
                                        contentRatings={movie.imdb.content_ratings} />
                                    <ContentRating
                                        id={movie.imdb.id}
                                        contentId={ImdbContentRatingId.profanity}
                                        contentRatings={movie.imdb.content_ratings} />
                                    <ContentRating
                                        id={movie.imdb.id}
                                        contentId={ImdbContentRatingId.alcohol}
                                        contentRatings={movie.imdb.content_ratings} />
                                </div>
                            </div>
                        </>}

                        {/* TODO(sanction-report): the report of a sanction is hidden for now
                        <div className="flex items-center gap-2">
                            <ActionIconButton title={t('reportSanction')} onClick={() => setSanctionReportOpen(true)}>
                                <Flag className="size-4" />
                            </ActionIconButton>
                        </div>
                        */}
                    </div>
                </div>
            </div>
            <div className="w-full md:max-w-2xl mx-auto px-4 space-y-4">
                <div className="md:hidden border-t border-border" />
                <MovieTimecode
                    movieId={movie.id}
                    type={movie.type}
                    tmdbId={movie.tmdb_id}
                    title={movie.title ?? movie.original_title}
                    year={movie.release?.release_date ? DateTime.fromISO(movie.release.release_date).year : null} />
                {(movie.overview || movie.genres) && <div className="space-y-2 border-t border-border pt-4">
                    <h2 className="text-lg md:text-xl text-foreground font-bold">{t('description')}</h2>
                    {movie.overview && <p className="text-sm text-foreground leading-relaxed">{movie.overview}</p>}
                    {movie.genres && <div className="flex flex-wrap gap-2 pt-1">
                        {movie.genres.map(genre => <Link
                            key={genre.slug}
                            href={`/timecodes?genre=${encodeURIComponent(genre.slug)}`}
                            className="rounded-full border border-border bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground select-none duration-300 hover:opacity-60"
                        >{genre.name}</Link>)}
                    </div>}
                </div>}
                {movie.collection && <MovieCollectionBanner backdropUrl={movie.collection.backdrop_url} movies={movie.collection.movies} />}
            </div>
        </div>

        {/* TODO(sanction-report): see the button above
        <SanctionReportDialog movie={movie} open={sanctionReportOpen} onOpenChange={setSanctionReportOpen} />
        */}

        {movie.trailer && <TrailerModal
            youtubeId={movie.trailer}
            open={trailerOpen}
            onClose={closeTrailer}
        />}
    </>);
};

/**
 * Round icon button of the movie actions row.
 * @param title
 * @param onClick
 * @param children - icon
 */
const ActionIconButton = ({ title, onClick, children }: { title: string, onClick: () => void, children: React.ReactNode }) => (
    <button
        type="button"
        title={title}
        aria-label={title}
        onClick={onClick}
        className="flex items-center justify-center size-9 rounded-full border border-border bg-secondary text-secondary-foreground select-none cursor-pointer duration-300 hover:opacity-60">
        {children}
    </button>
);

/**
 * Dialog for reporting a sanction a streamer received for this movie.
 * @param movie - the movie the sanction is reported for
 * @param open - whether the dialog is open
 * @param onOpenChange - opens or closes the dialog
 */
const SanctionReportDialog = ({
    movie,
    open,
    onOpenChange
}: {
    movie: MovieDetailResponse,
    open: boolean,
    onOpenChange: (open: boolean) => void
}) => {
    const { t } = useTranslation();
    const [isLoading, setLoading] = useState(false);

    return (<>
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>{t('reportSanction')}</DialogTitle>
                </DialogHeader>
                <MovieSanctionAddForm
                    movie={{
                        id: movie.id,
                        type: movie.type,
                        tmdb_id: movie.tmdb_id,
                        release_year: movie.release?.release_date ? DateTime.fromISO(movie.release.release_date).year : null,
                        title: movie.title,
                        original_title: movie.original_title,
                        poster_url: movie.poster_url,
                    }}
                    onSuccess={() => {
                        onOpenChange(false);
                        toast.success(t('sanctionReportSent'), { duration: 5000 });
                    }}
                    onLoading={setLoading} />
                <div className="text-xs text-muted-foreground leading-normal">{t('sanctionReportModerationNote')}</div>
            </DialogContent>
        </Dialog>

        {isLoading && <SpinnerFullScreen />}
    </>);
};

/**
 * Banner of the collection the movie belongs to with a few posters of its movies.
 * Opens the full list of the movies of the collection in a dialog.
 * @param backdropUrl - background image
 * @param movies - movies of the collection, in the order of release
 */
const MovieCollectionBanner = ({ backdropUrl, movies }: { backdropUrl: string | null, movies: MovieCard[] }) => {
    const { t } = useTranslation();
    const [isOpen, setOpen] = useState(false);

    if (movies.length < 2) return null;

    const shownPosters = movies.slice(0, 5);
    const hiddenCount = movies.length - shownPosters.length;

    return (<>
        <button
            type="button"
            onClick={() => setOpen(true)}
            className="group relative block w-full overflow-hidden rounded-xl border border-border/50 bg-secondary text-left cursor-pointer">
            {backdropUrl && <img
                className="absolute inset-0 h-full w-full object-cover scale-110 blur-xs duration-500 group-hover:scale-115"
                src={backdropUrl}
                alt="" />}
            <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/70 to-black/40" />

            <div className="relative z-1 flex items-end justify-between gap-4 p-4 sm:p-5">
                <div className="space-y-3 min-w-0">
                    <div className="text-lg sm:text-xl font-bold text-white">{t('partOfTheSeries')}</div>
                    <div className="flex items-center">
                        {shownPosters.map((item, index) => <img
                            key={item.id}
                            className={cn("w-10 h-14 sm:w-12 sm:h-[72px] shrink-0 rounded-md object-cover ring-2 ring-black/60 bg-accent", index > 0 && "-ml-3")}
                            src={item.poster_url || "/images/not_found_poster.webp"}
                            alt={item.title} />)}
                        {hiddenCount > 0 && <div className="-ml-3 w-10 h-14 sm:w-12 sm:h-[72px] shrink-0 rounded-md ring-2 ring-black/60 bg-black/70 backdrop-blur-xs flex items-center justify-center text-xs font-bold text-white">+{hiddenCount}</div>}
                    </div>
                </div>
                <div className="shrink-0 flex items-center gap-1 text-sm font-medium text-white/80 duration-300 group-hover:text-white">
                    <span className="max-sm:hidden">{t('view')}</span>
                    <ChevronRight className="size-5 duration-300 group-hover:translate-x-0.5" />
                </div>
            </div>
        </button>

        <Dialog open={isOpen} onOpenChange={setOpen}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{t('moviesOfTheSeries')}</DialogTitle>
                </DialogHeader>
                <div className="overflow-hidden -mx-6 -mb-6">
                    <ScrollArea className="max-h-[60vh] [&>[data-slot=scroll-area-viewport]]:max-h-[60vh]">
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
                                    <span className="text-xs text-muted-foreground font-medium">
                                        {item.release_year}{item.rating_imdb && <> · IMDb {item.rating_imdb}</>}
                                    </span>
                                </div>
                            </Link>)}
                        </div>
                    </ScrollArea>
                </div>
            </DialogContent>
        </Dialog>
    </>);
};

/**
 * MovieCompany component
 * Renders a list of companies with hazard coloring.
 * @param text - label for companies
 * @param companies - array of companies
 */
const MovieCompany = ({
    text,
    companies = null
}: {
    text: string,
    companies: MovieCheckCompany[] | null
}) => {
    return (
        <>
            <div>{text}</div>
            <div>
                {companies != null && companies.length > 0 ? (
                    companies.map((item, index) => {
                        let color: string | undefined;
                        switch (item.hazard_level) {
                            case 1:
                                color = 'text-purple-500';
                                break;
                            case 2:
                                color = 'text-destructive';
                                break;
                            case 3:
                                color = 'text-yellow-500';
                                break;
                            default:
                                color = undefined
                                break;
                        }
                        return (
                            <span key={index}>
                                {index > 0 && <>, </>}
                                {color ? (
                                    <span className={color}>{item.name}</span>
                                ) : (
                                    item.name
                                )}
                            </span>
                        );
                    })
                ) : (
                    'N/A'
                )}
            </div>
        </>
    );
};

/**
 * Displays a movie content rating with optional IMDb link and color.
 *
 * @param id IMDb movie ID
 * @param contentId Type of rating
 * @param contentRatings Array of ratings from backend
 * @param isLink Whether to link to IMDb guide
 */
const ContentRating = ({
    id,
    contentId,
    contentRatings,
    isLink = true,
}: {
    id: string
    contentId: ImdbContentRatingId
    contentRatings: ImdbContentRating[]
    isLink?: boolean
}) => {
    const { t } = useTranslation();
    let title: string;
    let hash: string;
    switch (contentId) {
        case ImdbContentRatingId.nudity:
            hash = "nudity";
            title = "sexNudity";
            break;
        case ImdbContentRatingId.violence:
            hash = "violence";
            title = "violence";
            break;
        case ImdbContentRatingId.profanity:
            hash = "profanity";
            title = "profanity";
            break;
        case ImdbContentRatingId.alcohol:
            hash = "alcohol";
            title = "alcoholDrugsSmoking";
            break;
        default:
            return <></>;
    }

    let url: string | undefined = isLink ? `https://www.imdb.com/title/${id}/parentalguide/#${hash}` : undefined;
    let color: string | undefined = undefined;
    let level: string | undefined;

    const contentRating: ImdbContentRating | undefined = contentRatings.find(item => contentId == item.content_id);

    if (contentRating != null) {
        switch (contentRating.level) {
            case 0:
                url = undefined;
                level = 'none';
                break;
            case 1:
                level = 'mild';
                color = 'text-lime-500';
                break;
            case 2:
                level = 'moderate';
                color = 'text-yellow-500';
                break;
            case 3:
                level = 'severe';
                color = 'text-destructive';
                break;
        }
    }

    return (
        <>
            <div>{t(title)}</div>
            <div>
                {!level && <>N/A</>}
                {level && !url && t(level)}
                {level && url && <a href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(color, color && "duration-300 hover:opacity-60")}>{t(level)}</a>}
            </div>
        </>
    );
};