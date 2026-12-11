import { TimecodeAuthor, TimecodeResponse, TimecodeSegment } from "@/types/timecode";
import { MovieType } from "@/enums/movie";
import { Button } from "./ui/button";
import { useEffect, useMemo, useState } from "react";
import { Check, Circle, CircleCheck } from "lucide-react";
import { removeDialog, renderDialog } from "@/utils/dialog";
import { secondsToTime } from "@/utils/format";
import { formatYears } from "@/utils/movie";
import i18n from "@/lib/i18n";
import { movieApi } from "@/api/movie";
import { timecodeApi } from "@/api/timecode";
import { MovieSearchTimecodesResponse } from "@/types/movie";
import { LoadingSpinner } from "./ui/loading";
import { event } from "@/utils/event";
import { EventType } from "@/enums/event";
import { incrementUsage } from "@/utils/settings";
import { cn } from "@/lib/utils";
import { TimecodeTag } from "@/enums/timecode";
import { TwitchContentClassification } from "@/enums/twitch";
import { debug } from "../debug/store";

export interface TimecodeSelect {
    contentClassifications: number[];
    segments: TimecodeSegment[];
}

interface RootProps {
    data: MovieSearchTimecodesResponse;
    onSelected: (data: TimecodeSelect | undefined) => void
};

// Steps of the dialog: a TV series goes author -> season -> episode -> timecode, a movie author -> timecode
type Step = "author" | "season" | "episode" | "timecode";

const MovieDialog = ({ data, onSelected }: RootProps) => {
    const [isLoading, setLoading] = useState<boolean>(false);
    const [step, setStep] = useState<Step>("author");
    const [selectedIndex, setSelectedIndex] = useState<number>(0);
    const [author, setAuthor] = useState<TimecodeAuthor | null>(null);
    const [authors, setAuthors] = useState<TimecodeAuthor[] | null>([]);
    const [timecode, setTimecode] = useState<TimecodeResponse | null>(null);

    const isTv = data.type === MovieType.TV;

    // TV series: the timecodes of all episodes; the author is chosen first, then the season and episode
    const [tvTimecodes, setTvTimecodes] = useState<TimecodeAuthor[]>([]);
    const [tvUserId, setTvUserId] = useState<number | null>(null);
    const [season, setSeason] = useState<number | null>(null);
    const [episode, setEpisode] = useState<number | null>(null);

    // Authors of the series (one item per author) with the number of their episodes
    const tvAuthors = useMemo(() => {
        const map = new Map<number, { user: TimecodeAuthor["user"]; count: number }>();
        tvTimecodes.forEach(t => {
            const item = map.get(t.user.id);
            if (item) item.count++;
            else map.set(t.user.id, { user: t.user, count: 1 });
        });
        return [...map.values()];
    }, [tvTimecodes]);

    // Timecodes of the selected author
    const userTimecodes = useMemo(
        () => tvTimecodes.filter(t => t.user.id === tvUserId && t.timecode.season != null && t.timecode.episode != null),
        [tvTimecodes, tvUserId]
    );
    const seasons = [...new Set(userTimecodes.map(t => t.timecode.season!))].sort((a, b) => a - b);
    const seasonEpisodes = userTimecodes
        .filter(t => t.timecode.season === season)
        .sort((a, b) => a.timecode.episode! - b.timecode.episode!);

    /**
     * Loads the timecode authors of the movie and selects the first one.
     */
    const loadAuthors = async () => {
        setLoading(true);
        try {
            const response = await movieApi.timecodeAuthors(data.id);
            if (response.success) {
                if (isTv) {
                    const list = (response.authors || []).filter(t => t.timecode.season != null && t.timecode.episode != null);
                    setTvTimecodes(list);

                    selectTvAuthor(list, list[0]?.user.id ?? null);
                    return;
                }

                setAuthors(response.authors || []);

                // Set the first author as selected by default
                setAuthor(response.authors && response.authors.length > 0 ? response.authors[0] : null);
                setSelectedIndex(0);
            }
        } catch (e) {
            if (import.meta.env.DEV) {
                console.error(e);
            }
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadAuthors();
    }, []);

    /**
     * Selects the timecode of the author for the episode.
     */
    const selectTvEpisode = (list: TimecodeAuthor[], userId: number | null, season: number | null, episode: number | null) => {
        setSeason(season);
        setEpisode(episode);
        setAuthor(list.find(t => t.user.id === userId && t.timecode.season === season && t.timecode.episode === episode) ?? null);
    };

    /**
     * Selects the author of a TV series: the episode stays if the author has it, otherwise the first episode of the same season or the first episode.
     */
    const selectTvAuthor = (list: TimecodeAuthor[], userId: number | null) => {
        setTvUserId(userId);
        const own = list
            .filter(t => t.user.id === userId)
            .sort((a, b) => (a.timecode.season! - b.timecode.season!) || (a.timecode.episode! - b.timecode.episode!));
        const has = (s: number | null | undefined, e: number | null | undefined) =>
            own.find(t => t.timecode.season === s && t.timecode.episode === e);

        const selected = has(season, episode)
            ?? own.find(t => t.timecode.season === season)
            ?? own[0];
        selectTvEpisode(list, userId, selected?.timecode.season ?? null, selected?.timecode.episode ?? null);
    };

    /**
     * Selects the season: the selected episode if the author has it in the season, otherwise the first one.
     */
    const handleSeasonChange = (newSeason: number) => {
        const list = userTimecodes
            .filter(t => t.timecode.season === newSeason)
            .sort((a, b) => a.timecode.episode! - b.timecode.episode!);
        const selected = list.find(t => t.timecode.episode === episode)
            ?? list[0];
        selectTvEpisode(tvTimecodes, tvUserId, newSeason, selected?.timecode.episode ?? null);
    };

    /**
    * Selects a timecode item and updates the selected index.
    * @param index - index of selected item
    * @param author - selected timecode author
    */
    const handleItemSelected = (index: number, author: TimecodeAuthor) => {
        setSelectedIndex(index);
        setAuthor(author);
    };

    /**
     * Handles pressing the back action button.
     */
    async function handleBack() {
        const previous: Record<Step, Step | null> = {
            author: null,
            season: "author",
            episode: "season",
            timecode: isTv ? "episode" : "author",
        };
        const previousStep = previous[step];
        if (previousStep) {
            setStep(previousStep);
            return;
        }
        remove();
    }

    /**
     * Handles pressing the next action button.
     */
    async function handleNext() {
        if (isTv && step == "author") {
            if (tvUserId != null) setStep("season");
            return;
        }
        if (step == "season") {
            if (season != null) setStep("episode");
            return;
        }
        if (!author) {
            return;
        }
        setLoading(true);
        if (step == "author" || step == "episode") {
            try {
                if (author.timecode.id === timecode?.id) {
                    setStep("timecode");
                    return;
                }
                const data = await timecodeApi.get(author.timecode.id);
                if (data.success) {
                    setTimecode(data);
                    setStep("timecode");
                    return;
                }
            } catch (e) {
                if (import.meta.env.DEV) {
                    console.error(e);
                }
                return;
            } finally {
                setLoading(false);
            }
        }

        if (step == "timecode" && timecode) {
            const { season = null, episode = null } = author.timecode;
            debug.setState({
                movie: { ...debug.getState().movie, id: data.id },
                timecode: { id: author.timecode.id, author: author.user.username, season, episode },
            });
            debug.info("censorship", "timecodeSelected", { author: author.user.username });
            onSelected({
                contentClassifications: timecode.content_classifications ?? [],
                segments: timecode.segments ?? []
            });
            event(EventType.TIMECODE_USED, author.timecode.id);
            incrementUsage("timecodesUsedCount");
            setLoading(false);
            remove();
            return;
        }
        onSelected(undefined);
    };


    return (
        <div className="mt:items-start mt:w-xl mt:h-96 mt:grid mt:grid-cols-[auto_1fr] mt:relative mt:m-4 mt:max-h-[calc(100vh-2rem)] mt:rounded-2xl mt:bg-background mt:border mt:border-border mt:overflow-hidden">
            <img className={cn(
                'mt:size-full mt:object-cover mt:object-center mt:border-border mt:pointer-events-none mt:select-none mt:duration-300',
                step == "timecode" ? 'mt:max-w-0' : 'mt:max-w-56 mt:border-r'
            )} src={data.poster_url || chrome.runtime.getURL("images/not_found_poster.webp")} />
            <div className="mt:overflow-hidden mt:grid mt:grid-rows-[auto_1fr_auto] mt:pt-6 mt:pl-6 mt:pb-4 mt:size-full mt:gap-4">
                <div className="mt:pr-6">
                    <div className="mt:text-xl mt:text-foreground mt:font-bold">{data.title || data.original_title}</div>
                    <div className="mt:text-xs mt:text-muted mt:font-medium mt:mt-1">{data.title != null ? data.original_title + " " : ""}({formatYears(data.type, data.release_year, data.end_year)})</div>
                </div>
                <div className={cn(
                    'mt:flex mt:flex-col mt:gap-2',
                    step != "timecode" ? "mt:overflow-hidden" : " mt:overflow-auto mt:pr-6"
                )}>
                    {step == "author" && isTv && !isLoading && tvAuthors.length == 0 && <div className="mt:text-sm mt:text-foreground mt:pr-6">{i18n.t('noTimecodesForEpisodes')}</div>}
                    {step == "author" && isTv && tvAuthors.length > 0 && <SelectList
                        title={i18n.t('selectTimecodes')}
                        items={tvAuthors.map(item => ({
                            key: item.user.id,
                            label: item.user.username || 'N/A',
                            info: i18n.t('episodesCount', { count: item.count }),
                            selected: tvUserId == item.user.id,
                            onSelect: () => selectTvAuthor(tvTimecodes, item.user.id),
                        }))}
                    />}
                    {step == "season" && <SelectList
                        title={i18n.t('selectSeason')}
                        items={seasons.map(s => ({
                            key: s,
                            label: i18n.t("seasonNumber", { season: s }),
                            info: i18n.t('episodesCount', { count: userTimecodes.filter(t => t.timecode.season === s).length }),
                            selected: season === s,
                            onSelect: () => handleSeasonChange(s),
                        }))}
                    />}
                    {step == "episode" && <SelectList
                        title={i18n.t('selectSeriesEpisode')}
                        items={seasonEpisodes.map(t => ({
                            key: t.timecode.episode!,
                            label: i18n.t("episodeNumber", { episode: t.timecode.episode }),
                            info: <SegmentsInfo author={t} />,
                            selected: episode === t.timecode.episode,
                            onSelect: () => selectTvEpisode(tvTimecodes, tvUserId, season, t.timecode.episode!),
                        }))}
                    />}
                    {step == "author" && <>
                        {!isTv && <>
                        <div className="mt:text-xs mt:text-foreground mt:font-semibold mt:pr-6">{i18n.t('selectTimecodes')}</div>
                        <div className="mt:flex mt:flex-col mt:flex-nowrap mt:gap-2 mt:overflow-auto mt:pr-6">
                            {authors?.map((item, index) =>
                                <div
                                    key={index}
                                    className="mt-select-itmes mt:flex mt:items-center mt:duration-300 mt:bg-secondary mt:text-foreground mt:border mt:border-border mt:rounded-lg mt:h-8 mt:gap-4 mt:px-2 mt:text-xs mt:font-medium mt:justify-between mt:select-none mt:cursor-pointer mt:hover:opacity-60"
                                    onClick={() => handleItemSelected(index, item)}>
                                    <div className="mt:flex mt:items-center mt:justify-start mt:gap-2">
                                        {selectedIndex == index
                                            ? <CircleCheck size={13} strokeWidth={3} className="mt:text-green" />
                                            : <Circle size={13} strokeWidth={3} className="mt:text-foreground" />
                                        }
                                        <div className="mt-select-itme-name">{item.user?.username || 'N/A'}</div>
                                    </div>
                                    <SegmentsInfo author={item} />
                                </div>
                            )}
                        </div>
                        </>}
                    </>}
                    {step == "timecode" && author && timecode && <>
                        <div className="mt-info-grid mt:grid mt:grid-cols-[auto_1fr] mt:gap-x-3 mt:gap-y-2 mt:text-sm mt:text-foreground">
                            <div>{i18n.t('author')}</div>
                            <div>{author.user.username}</div>
                            {isTv && author.timecode.season != null && author.timecode.episode != null && <>
                                <div>{i18n.t('episode')}</div>
                                <div>{i18n.t('seasonEpisode', { season: author.timecode.season, episode: author.timecode.episode })}</div>
                            </>}
                            <div>{i18n.t(author.timecode.segment_count > 0 ? 'timecodesCount' : 'timecodes')}</div>
                            <div>{author.timecode.segment_count}</div>
                            <div>{i18n.t('duration')}</div>
                            <div>{secondsToTime(author.timecode.duration)}</div>
                        </div>

                        {timecode?.segments && timecode?.segments.length > 0 && <>
                            <div className="mt:text-base mt:font-bold mt:text-foreground mt:border-t mt:border-border mt:mt-2 mt:mb-1 mt:pt-2">{i18n.t('timecodes')}</div>
                            <div className="mt:grid mt:grid-cols-[repeat(4,auto)_1fr] mt:gap-y-2 mt:text-sm">{timecode.segments.map((segment, index) => <SegmentItem key={index} segment={segment} />)}</div>
                        </>}

                        {timecode.content_classifications && timecode.content_classifications.length > 0 && <>
                            <div className="mt:text-base mt:font-bold mt:text-foreground mt:border-t mt:border-border mt:mt-2 mt:mb-1 mt:pt-2">{i18n.t('twitchContentClassification')}</div>
                            <div className="mt-info-grid mt:grid mt:grid-cols-[auto_1fr] mt:gap-2 mt:text-sm mt:text-foreground">
                                <ContentClassificationItem
                                    contentClassifications={timecode.content_classifications}
                                    type={TwitchContentClassification.POLITICS_AND_SENSITIVE_SOCIAL_ISSUES}
                                    localeKey='politicsAndSensitiveSocialIssues'
                                />
                                <ContentClassificationItem
                                    contentClassifications={timecode.content_classifications}
                                    type={TwitchContentClassification.DRUGS_INTOXICATION_TOBACCO}
                                    localeKey='drugsIntoxicationTobacco'
                                />
                                <ContentClassificationItem
                                    contentClassifications={timecode.content_classifications}
                                    type={TwitchContentClassification.GAMBLING}
                                    localeKey='gambling'
                                />
                                <ContentClassificationItem
                                    contentClassifications={timecode.content_classifications}
                                    type={TwitchContentClassification.PROFANITY_VULGARITY}
                                    localeKey='profanityVulgarity'
                                />
                                <ContentClassificationItem
                                    contentClassifications={timecode.content_classifications}
                                    type={TwitchContentClassification.SEXUAL_THEMES}
                                    localeKey='sexualThemes'
                                />
                                <ContentClassificationItem
                                    contentClassifications={timecode.content_classifications}
                                    type={TwitchContentClassification.VIOLENT_GRAPHIC}
                                    localeKey='violentGraphic'
                                />
                            </div>
                        </>}
                    </>}
                </div>
                <div className="mt:flex mt:justify-end mt:gap-2 mt:pr-6">
                    <Button variant="outline" onClick={handleBack}>
                        <span>{i18n.t(step != "author" ? 'back' : 'cancel')}</span>
                    </Button>
                    <Button onClick={handleNext}>
                        <span>{i18n.t(step == "timecode" ? 'apply' : 'next')}</span>
                    </Button>
                </div>
            </div>
            <LoadingSpinner isLoading={isLoading} dark={true} />
        </div>
    )
};

interface SelectListItem {
    key: number;
    label: string;
    info: React.ReactNode;
    selected: boolean;
    onSelect: () => void;
}

/**
 * List with a title where one item is selected (author, season, episode of a TV series).
 */
const SelectList = ({ title, items }: { title: string, items: SelectListItem[] }) => (
    <>
        <div className="mt:text-xs mt:text-foreground mt:font-semibold mt:pr-6">{title}</div>
        <div className="mt:flex mt:flex-col mt:flex-nowrap mt:gap-2 mt:overflow-auto mt:pr-6">
            {items.map(item =>
                <div
                    key={item.key}
                    className="mt-select-itmes mt:flex mt:items-center mt:duration-300 mt:bg-secondary mt:text-foreground mt:border mt:border-border mt:rounded-lg mt:h-8 mt:min-h-8 mt:gap-4 mt:px-2 mt:text-xs mt:font-medium mt:justify-between mt:select-none mt:cursor-pointer mt:hover:opacity-60"
                    onClick={item.onSelect}>
                    <div className="mt:flex mt:items-center mt:justify-start mt:gap-2">
                        {item.selected
                            ? <CircleCheck size={13} strokeWidth={3} className="mt:text-green" />
                            : <Circle size={13} strokeWidth={3} className="mt:text-foreground" />
                        }
                        <div className="mt-select-itme-name">{item.label}</div>
                    </div>
                    <div className="mt:text-[0.625rem] mt:font-bold">{item.info}</div>
                </div>
            )}
        </div>
    </>
);

/**
 * Number of timecodes and duration of the timecode.
 */
const SegmentsInfo = ({ author }: { author: TimecodeAuthor }) => (
    <div className="mt:flex mt:items-center mt:justify-end mt:gap-1 mt:text-[0.625rem] mt:font-bold">
        <div>{author.timecode.segment_count}</div>
        <div className="mt:w-px mt:h-2.5 mt:rounded-full mt:bg-muted" />
        <div>{secondsToTime(author.timecode.duration)}</div>
    </div>
);

/**
 * Content classification component.
 */
const ContentClassificationItem = ({
    contentClassifications,
    type,
    localeKey
}: {
    contentClassifications: number[],
    type: TwitchContentClassification,
    localeKey: string
}) => {
    if (!contentClassifications.includes(type)) return null;

    return (
        <>
            <Check size={13} strokeWidth={8} className="mt:bg-foreground mt:text-background mt:leading-normal mt:rounded-sm mt:p-0.5" />
            <div>{i18n.t('twitchContentClassificationOptions.' + localeKey)}</div>
        </>
    );
};

/**
 * Component with time and timecode description.
 */
const SegmentItem = ({ segment }: { segment: TimecodeSegment }) => {
    const [isRevealed, setIsRevealed] = useState<boolean>(false);

    const isSensitive = segment.description && Number(segment.tag_id) === TimecodeTag.SENSITIVE_EXPRESSIONS;

    // Determine whether to show the spoiler (must be sensitive and not yet opened)
    const showSpoiler = isSensitive && !isRevealed;

    /**
    * Handles hiding spoilers and displaying text.
    */
    const handleReveal = () => {
        if (isSensitive && !isRevealed) {
            setIsRevealed(true);
        }
    };

    return (
        <>
            <div className="mt:font-roboto">{secondsToTime(segment.start_time)}</div>
            <div className="mt:px-1">-</div>
            <div className="mt:font-roboto">{secondsToTime(segment.end_time)}</div>
            <div className="mt:px-1">—</div>
            <div
                onClick={handleReveal}
                className={cn(
                    "mt:text-foreground mt:leading-normal",
                    showSpoiler && 'mt:bg-foreground mt-animate-spoiler mt:rounded-sm mt:cursor-pointer')}>{segment.description ?? 'N/A'}</div>
        </>
    )
}


let container: HTMLDivElement;
export const renderMovieDialog = (props: RootProps) => renderDialog("movie", <MovieDialog {...props} />, (e) => container = e);

const remove = () => {
    if (!container) return;
    removeDialog(container);
};