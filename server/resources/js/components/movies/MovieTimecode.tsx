import { cn } from "@/lib/utils";
import { ApiError, fetchApi } from "@/utils/fetch";
import { useQuery } from '@tanstack/react-query';
import { Fragment, useEffect, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { TimecodeAuthor, TimecodeAuthorsResponse, TimecodeEpisode, TimecodeEpisodesResponse, TimecodeResponse, TimecodeSegment } from "@/types/timecode";
import { MovieType } from "@/types/movie";
import { TimecodeTag } from "@/enums/timecode";
import { secondsToTime } from "@/utils/format";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TwitchContentClassification } from "@/enums/twitch";
import { Check } from "lucide-react";
import { Skeleton } from "../ui/skeleton";
import { PostCommand } from "@/enums/post-command";
import { postCommand } from "@/utils/post-command";
import { useExtensionInstalled } from "@/hooks/useExtensionInstalled";
import { FilterChip } from "./MovieListFilters";

interface RootProps {
    movieId: number;
    type: MovieType;
    tmdbId: number | null;
    title: string;
    year: number | null;
};

export default function MovieTimecode({ movieId, type, tmdbId, title, year }: RootProps) {
    const { t } = useTranslation();
    const [selectedAuthor, setSelectedAuthor] = useState<TimecodeAuthor | null>(null);
    const isExtensionInstalled = useExtensionInstalled();
    const isTv = type === 'tv';
    const [selectedEpisode, setSelectedEpisode] = useState<TimecodeEpisode | null>(null);

    // Episodes of a TV series with timecodes
    const { data: episodesData, isLoading: isEpisodesLoading } = useQuery<TimecodeEpisodesResponse, ApiError>({
        queryKey: ['movie-episodes', movieId],
        queryFn: () => fetchApi<TimecodeEpisodesResponse>(`/api/v3/movies/${movieId}/timecodes/episodes`),
        enabled: isTv && !!movieId
    });
    const episodes = episodesData?.episodes ?? [];

    // Selecting the first episode after loading the list of episodes
    useEffect(() => {
        if (episodes.length > 0 && selectedEpisode === null) setSelectedEpisode(episodes[0]);
    }, [episodes, selectedEpisode]);

    // Timecode authors (of the selected episode for TV series)
    const episodeQuery = isTv && selectedEpisode ? `?season=${selectedEpisode.season}&episode=${selectedEpisode.episode}` : '';
    const { data: authorsData, isLoading: isAuthorsQueryLoading } = useQuery<TimecodeAuthorsResponse, ApiError>({
        queryKey: ['movie-authors', movieId, selectedEpisode?.season, selectedEpisode?.episode],
        queryFn: () => fetchApi<TimecodeAuthorsResponse>(`/api/v3/movies/${movieId}/timecodes/authors${episodeQuery}`),
        enabled: !!movieId && (!isTv || !!selectedEpisode)
    });
    const authors = authorsData?.authors ?? [];
    const isAuthorsLoading = isAuthorsQueryLoading || isEpisodesLoading;

    // Seasons with timecodes and the episodes with timecodes of the selected season
    const seasons = [...new Set(episodes.map(e => e.season))].sort((a, b) => a - b);
    const seasonEpisodes = episodes.filter(e => e.season === selectedEpisode?.season);

    /**
     * Selects a season of a TV series: its first episode with timecodes is selected.
     */
    const handleSeasonChange = (value: string) => {
        setSelectedEpisode(episodes.find(e => e.season === Number(value)) ?? null);
        setSelectedAuthor(null);
    };

    /**
     * Selects an episode of the season, the first author of it is selected after loading.
     */
    const handleEpisodeChange = (value: string) => {
        setSelectedEpisode(seasonEpisodes.find(e => e.episode === Number(value)) ?? null);
        setSelectedAuthor(null);
    };

    // Effect for selecting the first author after loading the list of authors
    useEffect(() => {
        if (authors.length > 0 && selectedAuthor === null) {
            setSelectedAuthor(authors[0]);
        }
    }, [authors, selectedAuthor]);

    // Timecodes
    const { data: timecodeData, isLoading: isTimecodesLoading } = useQuery<TimecodeResponse, ApiError>({
        queryKey: ['timecodes', selectedAuthor?.timecode.id],
        queryFn: () => fetchApi<TimecodeResponse>(`/api/v3/timecodes/${selectedAuthor?.timecode.id}`),
        enabled: !!selectedAuthor?.timecode.id
    });
    const segments = timecodeData?.segments ?? [];

    // Short view: the scenes close to each other are merged, it is remembered in the browser
    const [isCompact, setIsCompact] = useState<boolean>(false);
    useEffect(() => {
        try { setIsCompact(localStorage.getItem(COMPACT_STORAGE_KEY) === '1'); } catch { /* no storage */ }
    }, []);
    const changeCompact = (value: boolean) => {
        setIsCompact(value);
        try { localStorage.setItem(COMPACT_STORAGE_KEY, value ? '1' : '0'); } catch { /* no storage */ }
    };
    // The switch is shown only when there is something to merge
    const canMerge = groupSegments(segments, true).length < segments.length;

    /**
     * Opens the editor for adding a new timecode in the extension.
     */
    const handleOpenNewEditor = () => postCommand({
        command: PostCommand.ADD_TIMECODE,
        payload: { movie_id: movieId, ...(tmdbId != null && !isTv ? { tmdb_id: tmdbId } : {}), title, ...(year != null ? { year } : {}) }
    });

    return (<>
        <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg md:text-xl text-foreground font-bold">{t('timecodes')}</h2>
                {isAuthorsLoading && <Skeleton className="h-9 w-34" />}
                {/* For TV series on mobile: three selects in a separate row across the full width */}
                {!isAuthorsLoading && <div className={cn("items-center gap-2", isTv ? "grid w-full grid-cols-3 sm:flex sm:w-auto" : "flex")}>
                {authors.length > 0 && <Select
                    value={selectedAuthor ? String(selectedAuthor.timecode.id) : ""}
                    onValueChange={v => setSelectedAuthor(authors.find(author => String(author.timecode.id) == v) ?? null)}
                    disabled={authors.length <= 1}>
                    <SelectTrigger className={isTv ? "w-full sm:w-34" : "w-34"}>
                        <SelectValue placeholder={t('selectAuthor')} />
                    </SelectTrigger>
                    <SelectContent>{authors.map((itme, index) => <SelectItem key={index} value={String(itme.timecode.id)}>{itme.user.username}</SelectItem>)}</SelectContent>
                </Select>}
                {isTv && episodes.length > 0 && <>
                    <Select
                        value={selectedEpisode ? String(selectedEpisode.season) : ""}
                        onValueChange={handleSeasonChange}>
                        <SelectTrigger className="w-full sm:w-28" aria-label={t('season')}>
                            <SelectValue placeholder={t('season')} />
                        </SelectTrigger>
                        <SelectContent>{seasons.map(season => <SelectItem key={season} value={String(season)}>
                            {t('season')} {season}
                        </SelectItem>)}</SelectContent>
                    </Select>
                    <Select
                        value={selectedEpisode ? String(selectedEpisode.episode) : ""}
                        onValueChange={handleEpisodeChange}>
                        <SelectTrigger className="w-full sm:w-28" aria-label={t('episode')}>
                            <SelectValue placeholder={t('episode')} />
                        </SelectTrigger>
                        <SelectContent>{seasonEpisodes.map(item => <SelectItem key={item.episode} value={String(item.episode)}>
                            {t('episode')} {item.episode}
                        </SelectItem>)}</SelectContent>
                    </Select>
                </>}
                </div>}
            </div>
            {(isAuthorsLoading || isTimecodesLoading) && <Skeleton className="h-24 w-full" />}

            {!isTimecodesLoading && segments.length > 0 && <>
                {canMerge && <div className="flex flex-wrap gap-2">
                    <FilterChip active={!isCompact} onClick={() => changeCompact(false)}>
                        {t('allScenes')}
                    </FilterChip>
                    <FilterChip active={isCompact} onClick={() => changeCompact(true)}>
                        {t('compactView')}
                    </FilterChip>
                </div>}
                <SegmentList segments={segments} duration={selectedAuthor?.timecode.duration} isTv={isTv} isCompact={isCompact && canMerge} />
            </>}

            {!isAuthorsLoading && !isTimecodesLoading && (segments.length == 0 || authors.length == 0) && <p className="text-sm text-foreground">{authors.length == 0
                ? <Trans
                    i18nKey={isTv ? 'noOneHasAddedTimecodesTv' : 'noOneHasAddedTimecodes'}
                    components={{
                        extension: isExtensionInstalled ? <button
                            type="button"
                            onClick={handleOpenNewEditor}
                            className="text-link cursor-pointer" /> : <a
                            href="https://chromewebstore.google.com/detail/oicfghfgplgplodmidellkbfoachacjb?utm_source=movietimecode"
                            target="_blank"
                            rel="noopener"
                            className="text-link" />
                    }} />
                : t(isTv ? 'authorNotedTimecodesNotRequiredTv' : 'authorNotedTimecodesNotRequired')}</p>}
        </div>

        {(isAuthorsLoading || isTimecodesLoading) && <div className="space-y-2">
            <Skeleton className="h-9 w-34" />
            <Skeleton className="h-24" />
        </div>}
        {!isTimecodesLoading && timecodeData && timecodeData.content_classifications && timecodeData.content_classifications.length > 0 && <>
            <div className="border-t border-border" />
            <div className="space-y-2">
                <h2 className="text-lg md:text-xl text-foreground font-bold">{t('twitchContentClassification')}</h2>
                <div className="text-sm grid grid-cols-[auto_1fr] items-center gap-x-2 gap-y-1.5">
                    <ContentClassificationItem
                        contentClassifications={timecodeData.content_classifications}
                        type={TwitchContentClassification.POLITICS_AND_SENSITIVE_SOCIAL_ISSUES}
                        localeKey='politicsAndSensitiveSocialIssues'
                    />
                    <ContentClassificationItem
                        contentClassifications={timecodeData.content_classifications}
                        type={TwitchContentClassification.DRUGS_INTOXICATION_TOBACCO}
                        localeKey='drugsIntoxicationTobacco'
                    />
                    <ContentClassificationItem
                        contentClassifications={timecodeData.content_classifications}
                        type={TwitchContentClassification.GAMBLING}
                        localeKey='gambling'
                    />
                    <ContentClassificationItem
                        contentClassifications={timecodeData.content_classifications}
                        type={TwitchContentClassification.PROFANITY_VULGARITY}
                        localeKey='profanityVulgarity'
                    />
                    <ContentClassificationItem
                        contentClassifications={timecodeData.content_classifications}
                        type={TwitchContentClassification.SEXUAL_THEMES}
                        localeKey='sexualThemes'
                    />
                    <ContentClassificationItem
                        contentClassifications={timecodeData.content_classifications}
                        type={TwitchContentClassification.VIOLENT_GRAPHIC}
                        localeKey='violentGraphic'
                    />
                </div>
            </div>
        </>}
    </>);
};

// Scenes with a gap up to this many seconds are merged in the short view
const MERGE_GAP = 20;
const COMPACT_STORAGE_KEY = 'timecodes_compact';

/**
 * Scenes shown as one row of the timeline.
 */
interface SceneGroup {
    segments: TimecodeSegment[];
    start: number;
    end: number;
}

/**
 * Sorts the scenes and, in the short view, merges the ones whose gap is up to MERGE_GAP seconds.
 */
const groupSegments = (segments: TimecodeSegment[], isCompact: boolean): SceneGroup[] => {
    const groups: SceneGroup[] = [];
    for (const segment of [...segments].sort((a, b) => a.start_time - b.start_time)) {
        const last = groups[groups.length - 1];
        if (isCompact && last && segment.start_time - last.end <= MERGE_GAP) {
            last.segments.push(segment);
            last.end = Math.max(last.end, segment.end_time);
        } else {
            groups.push({ segments: [segment], start: segment.start_time, end: segment.end_time });
        }
    }
    return groups;
};

/**
 * Description of a scene. Sensitive expressions are hidden under a spoiler until clicked.
 */
const SegmentDescription = ({ segment }: { segment: TimecodeSegment }) => {
    const [isRevealed, setIsRevealed] = useState<boolean>(false);
    const showSpoiler = !!segment.description && Number(segment.tag_id) === TimecodeTag.SENSITIVE_EXPRESSIONS && !isRevealed;

    return <span
        onClick={() => showSpoiler && setIsRevealed(true)}
        className={cn(showSpoiler && 'bg-foreground text-foreground animate-pulse rounded-sm cursor-pointer')}>{segment.description}</span>;
};

/**
 * Badge of a content tag.
 */
const TagBadge = ({ tag }: { tag: number }) => {
    const { t } = useTranslation();
    if (!TAG_STYLES[tag] || !TAG_LABEL_KEYS[tag]) return null;

    return <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 py-px text-xs font-medium", TAG_STYLES[tag].chip)}>
        <span className={cn("size-1.5 shrink-0 rounded-full", TAG_STYLES[tag].dot)} />
        {t(TAG_LABEL_KEYS[tag])}
    </span>;
};

/**
 * Row of the timeline.
 * Merged scenes show each of their tags once and all their descriptions.
 */
const SceneGroupItem = ({ group, isFirst }: { group: SceneGroup, isFirst: boolean }) => {
    const tags = [...new Set(group.segments.map(segment => Number(segment.tag_id)))];
    // Scenes without a description show only the tag and the time
    const described = group.segments.filter(segment => !!segment.description?.trim());

    return (
        <>
            <div className="text-right font-roboto tabular-nums whitespace-nowrap pb-3.5">
                {secondsToTime(group.start)}
                <div className="text-xs font-medium text-muted-foreground">{secondsToTime(group.end)}</div>
            </div>
            <TimelineRail isFirst={isFirst} dotClassName={TAG_STYLES[tags[0]]?.dot ?? "bg-foreground"} />
            <div className="pb-3.5 space-y-0.5">
                {tags.length > 0 && <div className="flex flex-wrap gap-1">{tags.map(tag => <TagBadge key={tag} tag={tag} />)}</div>}
                {described.length > 1
                    ? <ul className="space-y-0.5 leading-relaxed">{described.map(segment => <li key={segment.id} className="flex gap-2">
                        <span className="text-muted-foreground">•</span>
                        <span><SegmentDescription segment={segment} /></span>
                    </li>)}</ul>
                    : described.length == 1 && <div className="leading-relaxed"><SegmentDescription segment={described[0]} /></div>}
            </div>
        </>
    );
};

/**
 * Cell of the line of the vertical timeline.
 */
const TimelineRail = ({ isFirst = false, isLast = false, isDashed = false, dotClassName }: {
    isFirst?: boolean;
    isLast?: boolean;
    isDashed?: boolean;
    dotClassName?: string;
}) => (
    <div className="relative">
        <div className={cn(
            "absolute left-[6px] w-0",
            isDashed ? "border-l-2 border-dashed border-white/15" : "border-l-2 border-white/15",
            isFirst ? "top-2" : "top-0",
            isLast ? "h-2" : "bottom-0",
        )} />
        {dotClassName && <span className={cn("absolute left-px top-[5px] size-3 rounded-full ring-[3px] ring-background", dotClassName)} />}
    </div>
);

/**
 * Vertical timeline of the scenes.
 */
const SegmentList = ({ segments, duration, isTv, isCompact }: { segments: TimecodeSegment[], duration: number | null | undefined, isTv: boolean, isCompact: boolean }) => {
    const { t } = useTranslation();
    const groups = groupSegments(segments, isCompact);

    /**
     * Length of a gap.
     */
    const gapText = (seconds: number) => {
        const total = Math.max(Math.round(seconds / 60), 1);
        const hours = Math.floor(total / 60);
        const minutes = total % 60;
        if (!hours) return t('durationMinutes', { minutes });
        return minutes ? t('durationHoursMinutes', { hours, minutes }) : t('durationHours', { hours });
    };

    // Gaps shorter than a minute are not written
    const MIN_GAP = 60;
    let previousEnd = 0;

    return (
        <div className="grid grid-cols-[auto_14px_minmax(0,1fr)] gap-x-3 text-sm">
            {groups.map((group, index) => {
                const gap = group.start - previousEnd;
                previousEnd = Math.max(previousEnd, group.end);
                const hasGap = gap >= MIN_GAP;
                return <Fragment key={group.segments[0].id}>
                    {hasGap && <>
                        <div />
                        <TimelineRail isFirst={index === 0} isDashed />
                        <div className="pb-3.5 font-roboto text-xs text-muted-foreground">
                            {t(index === 0 ? 'gapBeforeFirstScene' : 'gapBetweenScenes', { time: gapText(gap) })}
                        </div>
                    </>}
                    <SceneGroupItem group={group} isFirst={index === 0 && !hasGap} />
                </Fragment>;
            })}
            {!!duration && duration > 0 && <>
                <div className="text-right font-roboto tabular-nums text-muted-foreground">{secondsToTime(duration)}</div>
                <TimelineRail isLast isDashed dotClassName="bg-white/25" />
                <div className="font-roboto text-xs text-muted-foreground pt-0.5">
                    {t(isTv ? 'endOfEpisode' : 'endOfMovie')}
                </div>
            </>}
        </div>
    );
}

/**
 * Translation keys of the content tags.
 */
const TAG_LABEL_KEYS: Record<number, string> = {
    [TimecodeTag.NUDITY]: "nudity",
    [TimecodeTag.SEXUAL_CONTENT_WITHOUT_NUDITY]: "sexualContentWithoutNudity",
    [TimecodeTag.EROTIC_SOUNDS]: "eroticSounds",
    [TimecodeTag.VIOLENCE]: "violence",
    [TimecodeTag.SENSITIVE_EXPRESSIONS]: "sensitiveExpressions",
    [TimecodeTag.USE_DRUGS_ALCOHOL_TOBACCO]: "useDrugsAlcoholTobacco",
    [TimecodeTag.PROHIBITED_SYMBOLS]: "prohibitedSymbols",
};

/**
 * Colors of the content tags.
 */
const TAG_STYLES: Record<number, { chip: string; dot: string }> = {
    [TimecodeTag.NUDITY]: { chip: "bg-orange-500/15 border-orange-500/25 text-orange-400", dot: "bg-orange-400" },
    [TimecodeTag.SEXUAL_CONTENT_WITHOUT_NUDITY]: { chip: "bg-amber-500/15 border-amber-500/25 text-amber-400", dot: "bg-amber-400" },
    [TimecodeTag.EROTIC_SOUNDS]: { chip: "bg-yellow-500/15 border-yellow-500/25 text-yellow-400", dot: "bg-yellow-400" },
    [TimecodeTag.VIOLENCE]: { chip: "bg-red-500/15 border-red-500/25 text-red-400", dot: "bg-red-400" },
    [TimecodeTag.SENSITIVE_EXPRESSIONS]: { chip: "bg-fuchsia-500/15 border-fuchsia-500/25 text-fuchsia-400", dot: "bg-fuchsia-400" },
    [TimecodeTag.USE_DRUGS_ALCOHOL_TOBACCO]: { chip: "bg-blue-500/15 border-blue-500/25 text-blue-400", dot: "bg-blue-400" },
    [TimecodeTag.PROHIBITED_SYMBOLS]: { chip: "bg-indigo-500/15 border-indigo-500/25 text-indigo-400", dot: "bg-indigo-400" },
};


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
    const { t } = useTranslation();
    if (!contentClassifications.includes(type)) return null;

    return (
        <>
            <div>
                <Check size={13} strokeWidth={8} className="text-background bg-foreground rounded-xs p-0.5" />
            </div>
            <div>{t('twitchContentClassificationOptions.' + localeKey)}</div>
        </>
    );
};
