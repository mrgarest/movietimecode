import AccordionFaqContent from "@/components/AccordionFaqContent";
import { moviePath } from "@/utils/movie";
import ChromeWebStoreBadge from "@/components/ChromeWebStoreBadge";
import MovieLatestCarousel from "@/components/movies/MovieLatestCarousel";
import MovieSearch from "@/components/movies/MovieSearch";
import { Accordion, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { FaqItem } from "@/types/faq";
import { MovieCard, MovieImportResponse, MovieSearchItem } from "@/types/movie";
import { fetchApi } from "@/utils/fetch";
import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, router } from '@inertiajs/react'
import { MetaTag } from "@/components/MetaTag";
import { supportedSitesText } from "@/utils/sites";
import { useState } from "react";
import { SpinnerFullScreen } from "@/components/ui/spinner";
import { event } from "@/utils/event";
import { EventType } from "@/enums/event";
import RateDialog from "@/components/RateDialog";
import { useRateStore } from "@/store/useRateStore";

interface Props {
    latestChecked: MovieCard[];
    latestTimecodes: MovieCard[];
}

export default function HomePage({ latestChecked, latestTimecodes }: Props) {
    const { t } = useTranslation();
    const [isSpinner, setSpinner] = useState<boolean>(false);
    // The movie that will be opened after the rate dialog is closed
    const [pendingMovie, setPendingMovie] = useState<MovieSearchItem | null>(null);
    const { incrementMovieSearchCount, setDialogShown, shouldShowDialog } = useRateStore();

    /**
     * Handles the selected movie. If it is time to ask for a rating, shows the rate dialog first.
     * @param movie 
     */
    const handleMovieSelected = (movie: MovieSearchItem) => {
        if (shouldShowDialog()) {
            setPendingMovie(movie);
            return;
        }
        openMovie(movie);
    };

    /**
     * Closes the rate dialog and opens the selected movie.
     */
    const handleRateDialogClose = () => {
        setDialogShown();
        setPendingMovie(null);
        if (pendingMovie) openMovie(pendingMovie);
    };

    /**
     * Opening the movie page.
     * @param movie 
     */
    const openMovie = async (movie: MovieSearchItem) => {
        // if the movie already exists, just open it
        if (movie.id && movie.slug) {
            event(EventType.CHECK_MOVIE, movie.id);
            incrementMovieSearchCount();
            router.visit(moviePath(movie));
            return;
        }

        // Import the movie and then open it
        setSpinner(true);

        // If the import fails, the legacy URL with the TMDB ID shows the page if the movie exists or 404
        let url: string | null = movie.type === 'tv' ? null : `/movies/${movie.tmdb_id}`;
        try {
            const data = await fetchApi<MovieImportResponse>(`/api/v3/movies/tmdb/${movie.tmdb_id}/import?type=${movie.type}`, { method: "POST" });
            if (data.success) {
                event(EventType.CHECK_MOVIE, data.id);
                incrementMovieSearchCount();
                url = moviePath(data);
            }
        } finally {
            setSpinner(false);
            if (url) router.visit(url);
        }
    };

    const faqItems: FaqItem[] = [
        {
            value: "why-is-this-extension-needed",
            title: t('faqItems.whyIsThisExtensionNeeded.title'),
            content: [
                { type: "text", value: t('faqItems.whyIsThisExtensionNeeded.content.0') },
                { type: "text", value: t('faqItems.whyIsThisExtensionNeeded.content.1') }
            ]
        },
        {
            value: "where-does-the-extension-work",
            title: t('faqItems.whereDoesExtensionWork.title'),
            content: [
                { type: "text", value: t('faqItems.whereDoesExtensionWork.content', { sites: supportedSitesText() }) }
            ]
        },
        {
            value: "how-to-add-timecodes",
            title: t('faqItems.howToAddTimecodes.title'),
            content: [
                { type: "text", value: t('faqItems.howToAddTimecodes.content') },
                { type: "image", src: "images/faq/add-timecodes.webp" }
            ]
        },
        {
            value: "can-i-connect-obs-or-streamlabs",
            title: t('faqItems.canConnectObsOrStreamlabs.title'),
            content: [
                { type: "text", value: t('faqItems.canConnectObsOrStreamlabs.content.0') },
                { type: "text", value: t('faqItems.canConnectObsOrStreamlabs.content.1') },
                { type: "text", value: t('faqItems.canConnectObsOrStreamlabs.content.2') },
                { type: "image", src: "images/faq/ws-obsstudio.webp", alt: "OBS" },
                { type: "image", src: "images/faq/ws-streamlabs.webp", alt: "Streamlabs" }
            ]
        },
        {
            value: "can-i-stream-movies-on-twitch",
            title: t('faqItems.canStreamMoviesOnTwitch.title'),
            content: [
                { type: "text", value: t('faqItems.canStreamMoviesOnTwitch.content.0') },
                { type: "text", value: t('faqItems.canStreamMoviesOnTwitch.content.1') }
            ]
        },
        {
            value: "which-studios-to-avoid",
            title: t('faqItems.whichStudiosAvoid.title'),
            content: [
                { type: "text", value: t('faqItems.whichStudiosAvoid.content.0') },
                { type: "text", value: t('faqItems.whichStudiosAvoid.content.1') }
            ]
        },
        {
            value: "how-to-protect-yourself-from-ban",
            title: t('faqItems.howToProtectYourselfFromBan.title'),
            content: [
                { type: "text", value: t('faqItems.howToProtectYourselfFromBan.content.0') },
                { type: "text", value: t('faqItems.howToProtectYourselfFromBan.content.1') },
                { type: "text", value: t('faqItems.howToProtectYourselfFromBan.content.2') },
                { type: "text", value: t('faqItems.howToProtectYourselfFromBan.content.3') }
            ]
        }
    ];

    return (<>
        <MetaTag
            noSiteName
            title={t('seoTitle')}
            description={t('seoDescription')} />
        {isSpinner && <SpinnerFullScreen />}
        <RateDialog open={pendingMovie !== null} onClose={handleRateDialogClose} />
        <div className="pt-6 sm:pt-15 pb-20 px-4 mx-auto">
            <div className="size-24 relative mx-auto select-none pointer-events-none">
                <img src="/images/icon.gif" className="size-full rounded-full absolute z-1" />
                <div className="size-18 bg-[#598e3f] blur-xl rounded-full absolute z-0 -left-1 -bottom-2 opacity-45" />
            </div>
            <h1 className="text-5xl min-[370px]:text-6xl min-[420px]:text-7xl text-center font-nunito font-extrabold mt-6 mb-3 text-shadow-lg/40 text-shadow-white/30 flex flex-col sm:flex-row sm:gap-4"><span>Movie</span><span>Timecode</span></h1>
            <p className="max-w-lg mx-auto text-center text-xs sm:text-sm font-normal text-white/70 text-shadow-lg/20  text-shadow-white/20">{t('seoDescription')}</p>
            <MovieSearch
                inputSize="lg"
                className="max-w-md mx-auto my-5"
                onSelected={handleMovieSelected}
                placeholder={t('enterMovieTitleToCheckIt')} />
            <div className="mt-5 flex justify-center"><ChromeWebStoreBadge /></div>
        </div>
        <div className="space-y-10 md:space-y-16 overflow-hidden pb-6">
            <MovieLatestCarousel
                loop
                autoplay
                title={t('latestCheckedMovies')}
                movies={latestChecked} />
            <MovieLatestCarousel
                seeMoreUrl="/timecodes"
                title={t('latestAddedTimecodes')}
                movies={latestTimecodes} />
        </div>
        <div className="pt-4 sm:py-5">
            <div className="mb-2 sm:mb-4 text-xl sm:text-3xl font-bold sm:text-center px-4">{t('frequentlAskedQuestion')}</div>
            <Accordion
                type="single"
                collapsible
                className="w-full max-w-2xl mx-auto">
                {faqItems.map((item) => <AccordionItem
                    id={item.value}
                    key={item.value}
                    value={item.value}
                    className="border-b px-4 last:border-b-0">
                    <AccordionTrigger className="sm:text-base">{item.title}</AccordionTrigger>
                    <AccordionFaqContent item={item} />
                </AccordionItem>)}
            </Accordion>
            <div className="flex justify-center">
                <Link
                    href="/faq"
                    className="group relative flex items-center gap-1 py-1 text-sm font-medium tracking-tight text-muted-foreground transition-colors hover:text-foreground uppercase">
                    <span>{t('otherFaq')}</span>
                    <ChevronRight
                        strokeWidth={2.5}
                        className="size-4 transition-transform duration-300 group-hover:translate-x-1" />
                </Link>
            </div>
        </div>
    </>);
};