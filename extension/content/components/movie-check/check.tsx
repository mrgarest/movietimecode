import { ImdbContentRating, MovieCheckResponse, MovieCheckCompany, MovieSearchItem } from "@/types/movie";
import { MovieType } from "@/enums/movie";
import { useEffect, useState } from "react";
import config from "config";
import { fetchBackground, resolveMovieId } from "@/utils/fetch";
import { formatYears, movieUrl } from "@/utils/movie";
import { ImdbContentRatingId } from "@/enums/imdb";
import i18n from "@/lib/i18n";
import { event } from "@/utils/event";
import { EventType } from "@/enums/event";
import { incrementUsage } from "@/utils/settings";
import { cn } from "@/lib/utils";
import { DateTime } from "luxon"
import { ExternalLink } from "lucide-react";
import { LegalAgeLink } from "../legal-age-link";

interface RootProps {
    movie: MovieSearchItem;
    onLoading: (b: boolean) => void;
    onError: (msg: string) => void;
}

export default function Check({ movie, onLoading, onError }: RootProps) {
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [movieCheck, setMovieCheck] = useState<MovieCheckResponse | undefined>(undefined);

    /**
     * Initialize movie check data from API.
     * @param movie - movie object
     */
    const initCheck = async (movie: MovieSearchItem) => {
        if (isLoading) return;
        onLoading(true);
        setIsLoading(true);
        try {
            const movieId = await resolveMovieId(movie);
            const response = movieId
                ? await fetchBackground<MovieCheckResponse>(`${config.baseUrl}/api/v3/movies/${movieId}/check`)
                : null;
            if (response?.success) {
                setMovieCheck(response);
                event(EventType.CHECK_MOVIE, response.id);
                incrementUsage("movieChecksCount");
            } else onError(i18n.t("checkFailed"));
        } catch (e) {
            if (config.debug) {
                console.error(e);
            }
            onError(i18n.t("unknownError"));
        }

        setIsLoading(false);
        onLoading(false);
    };

    // Run initCheck when movie changes.
    useEffect(() => {
        initCheck(movie);
    }, [movie]);

    if (!movieCheck) return <></>;

    return (
        <>
            <div className="mt-movie-item mt:relative mt:flex mt:items-center mt:pt-6 mt:pb-4 mt:px-6 ,mt:gap-3 md-rounded-sm mt:gap-4">
                <img
                    className="mt:w-16 mt:pointer-events-none mt:rounded-md"
                    src={movie.poster_url || chrome.runtime.getURL("images/not_found_poster.webp")} />
                <div className="mt:flex mt:flex-col mt:gap-1">
                    <span className="mt:text-xl mt:text-foreground mt:font-semibold">{movie.title ? movie.title : movie.original_title}</span>
                    {movie.title != null && <h2 className="mt:text-sm mt:text-muted mt:font-medium">{movie.original_title}</h2>}
                </div>
                <a
                    href={movieUrl(movieCheck)}
                    target="_blank"
                    rel="noopener"
                    title={i18n.t("openOnSite")}
                    aria-label={i18n.t("openOnSite")}
                    className="mt:absolute mt:right-6 mt:bottom-4 mt:block mt:leading-none mt:text-foreground">
                    <ExternalLink strokeWidth={2.5} className="mt-button-ico" />
                </a>
            </div>
            <div className="mt:flex mt:flex-col mt:gap-4 mt:pb-6 mt:px-6 mt:overflow-auto">
                <div className="mt:grid mt:grid-cols-[auto_1fr] mt:gap-x-3 mt:gap-y-2 mt:text-sm mt:text-foreground">
                    <div>{i18n.t(movieCheck.type === MovieType.TV ? "releaseYears" : "releaseDate")}</div>
                    <div className={cn(movieCheck.release?.hazard == true && "mt:text-destructive")}>{!movieCheck.release ? 'N/A'
                        : movieCheck.type === MovieType.TV
                            ? formatYears(
                                movieCheck.type,
                                DateTime.fromISO(movieCheck.release.release_date).year,
                                movieCheck.release.end_date ? DateTime.fromISO(movieCheck.release.end_date).year : null
                            )
                            : DateTime.fromISO(movieCheck.release.release_date)
                                .setLocale(i18n.language)
                                .toFormat('d MMMM yyyy')
                    }</div>
                    <MovieCompany text={i18n.t("production")} companies={movieCheck.productions} />
                    <MovieCompany text={i18n.t("distributors")} companies={movieCheck.distributors} />
                    {movieCheck.ban_count != null && movieCheck.ban_count > 0 && <>
                        <div>{i18n.t('banCount')}</div>
                        <div className="mt:text-destructive mt:font-medium">{movieCheck.ban_count}</div>
                    </>}
                    {movieCheck.sitrike_count != null && movieCheck.sitrike_count > 0 && <>
                        <div>{i18n.t('strikeCount')}</div>
                        <div className="mt:text-destructive mt:font-medium">{movieCheck.sitrike_count}</div>
                    </>}
                    {/* "Not needed" is noted per episode, so for a TV series it says nothing about the whole series */}
                    {movieCheck.segments_count !== null && !(movieCheck.type === MovieType.TV && movieCheck.segments_count === 0) && <>
                        <div>{i18n.t(movieCheck.segments_count !== null && movieCheck.segments_count > 0
                            ? 'timecodes_many'
                            : 'timecodes'
                        )}</div>
                        <div className={cn(movieCheck.segments_count !== 0 && "mt:font-medium")}>{movieCheck.segments_count === 0
                            ? i18n.t('usersNotedThatTheyNotNeeded')
                            : movieCheck.segments_count
                        }</div>
                    </>}

                    {movieCheck.aznude?.is_nude && <>
                        <div>AZNude</div>
                        <div>
                            <LegalAgeLink
                                href={movieCheck.aznude.url}
                                className="mt:text-yellow mt:duration-300 mt:cursor-pointer mt:hover:opacity-60 mt:leading-normal">{i18n.t(movieCheck.type === MovieType.TV ? 'nudityWarningTv' : 'nudityWarning')}</LegalAgeLink>
                        </div>
                    </>}
                </div>

                {movieCheck.recommendation && <div className="mt:border-t mt:border-border">
                    <div className="mt:text-base mt:font-bold mt:text-foreground mt:my-3">{i18n.t('recommendation')}</div>
                    <div className={cn("mt:text-sm mt:leading-normal",
                        movieCheck.recommendation.color == 'red' && "mt:text-destructive",
                        movieCheck.recommendation.color == 'yellow' && "mt:text-yellow",
                    )}>{movieCheck.recommendation.message}</div>
                </div>}

                {movieCheck.imdb?.content_ratings && <div className="mt:border-t mt:border-border">
                    <div className="mt:text-base mt:font-bold mt:text-foreground mt:my-3">{i18n.t('imdbContentRating')}</div>
                    <div className="mt:grid mt:grid-cols-[auto_1fr] mt:gap-x-3 mt:gap-y-2 mt:text-sm mt:text-foreground">
                        <ContentRating
                            id={movieCheck.imdb.id}
                            contentId={ImdbContentRatingId.nudity}
                            contentRatings={movieCheck.imdb.content_ratings} />
                        <ContentRating
                            id={movieCheck.imdb.id}
                            contentId={ImdbContentRatingId.violence}
                            contentRatings={movieCheck.imdb.content_ratings} />
                        <ContentRating
                            id={movieCheck.imdb.id}
                            contentId={ImdbContentRatingId.profanity}
                            contentRatings={movieCheck.imdb.content_ratings} />
                        <ContentRating
                            id={movieCheck.imdb.id}
                            contentId={ImdbContentRatingId.alcohol}
                            contentRatings={movieCheck.imdb.content_ratings} />
                    </div>
                </div>}
            </div>
        </>
    )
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
            <div className="mt:leading-normal">
                {companies != null && companies.length > 0 ? (
                    companies.map((item, index) => {
                        let color: string | undefined;
                        switch (item.hazard_level) {
                            case 1:
                                color = 'purple';
                                break;
                            case 2:
                                color = 'destructive';
                                break;
                            case 3:
                                color = 'yellow';
                                break;
                            default:
                                color = undefined
                                break;
                        }
                        return (
                            <span key={index}>
                                {index > 0 && <>, </>}
                                {color ? (
                                    <span style={{ color: `var(--mt-color-${color})` }}>{item.name}</span>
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
                level = "none";
                break;
            case 1:
                level = "mild";
                color = 'green';
                break;
            case 2:
                level = "moderate";
                color = 'yellow';
                break;
            case 3:
                level = "severe";
                color = 'destructive';
                break;
        }
    }

    const style = { style: { color: `var(--mt-color-${color})` } };

    return (
        <>
            <div>{i18n.t(title)}</div>
            <div {...(level && !url && color ? style : {})}>
                {!level && <>N/A</>}
                {level && !url && i18n.t(level)}
                {level && url && <a href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    {...(color ? style : {})}>{i18n.t(level)}</a>}
            </div>
        </>
    );
};