import { Fragment, useState } from "react";
import { TimecodeSegment } from "@/types/timecode";
import { TimecodeTag } from "@/enums/timecode";
import { secondsToTime } from "@/utils/format";
import { cn } from "@/lib/utils";
import i18n from "@/lib/i18n";
import { tagLabel, tagStyle } from "@/utils/tag";

// Gaps shorter than a minute are not written
const MIN_GAP = 60;

/**
 * Length of a gap.
 */
const gapText = (seconds: number) => {
    // Rounded to whole minutes first, so 59 min 59 s is 1 h and not 60 min
    const total = Math.max(Math.round(seconds / 60), 1);
    const hours = Math.floor(total / 60);
    const minutes = total % 60;
    if (!hours) return i18n.t('durationMinutes', { minutes });
    return minutes ? i18n.t('durationHoursMinutes', { hours, minutes }) : i18n.t('durationHours', { hours });
};

/**
 * Vertical timeline of the scenes in three columns.
 */
export default function SegmentTimeline({ segments, duration, isTv }: { segments: TimecodeSegment[], duration: number | null | undefined, isTv: boolean }) {
    const sorted = [...segments].sort((a, b) => a.start_time - b.start_time);
    let previousEnd = 0;

    return (
        <div className="mt:grid mt:grid-cols-[auto_14px_minmax(0,1fr)] mt:gap-x-3 mt:text-sm mt:text-foreground">
            {sorted.map((segment, index) => {
                const gap = segment.start_time - previousEnd;
                previousEnd = Math.max(previousEnd, segment.end_time);
                const hasGap = gap >= MIN_GAP;
                return <Fragment key={segment.id}>
                    {hasGap && <>
                        <div />
                        <TimelineRail isFirst={index === 0} isDashed />
                        <div className="mt:pb-3.5 mt:font-roboto mt:text-xs mt:text-white/60">
                            {i18n.t(index === 0 ? 'gapBeforeFirstScene' : 'gapBetweenScenes', { time: gapText(gap) })}
                        </div>
                    </>}
                    <SegmentItem segment={segment} isFirst={index === 0 && !hasGap} />
                </Fragment>;
            })}
            {!!duration && duration > 0 && <>
                <div className="mt:text-right mt:font-roboto mt:tabular-nums mt:text-white/60">{secondsToTime(duration)}</div>
                <TimelineRail isLast isDashed dotClassName="mt:bg-white/25" />
                <div className="mt:font-roboto mt:text-xs mt:text-white/60 mt:pt-0.5">
                    {i18n.t(isTv ? 'endOfEpisode' : 'endOfMovie')}
                </div>
            </>}
        </div>
    );
}

/**
 * Cell of the line of the vertical timeline.
 */
const TimelineRail = ({ isFirst = false, isLast = false, isDashed = false, dotClassName }: {
    isFirst?: boolean;
    isLast?: boolean;
    isDashed?: boolean;
    dotClassName?: string;
}) => (
    <div className="mt:relative">
        <div className={cn(
            "mt:absolute mt:left-[6px] mt:w-0 mt:border-l-2 mt:border-white/15",
            isDashed && "mt:border-dashed",
            isFirst ? "mt:top-2" : "mt:top-0",
            isLast ? "mt:h-2" : "mt:bottom-0",
        )} />
        {dotClassName && <span className={cn("mt:absolute mt:left-px mt:top-[5px] mt:size-3 mt:rounded-full mt:ring-[3px] mt:ring-background", dotClassName)} />}
    </div>
);

/**
 * Scene of the timeline.
 */
const SegmentItem = ({ segment, isFirst }: { segment: TimecodeSegment, isFirst: boolean }) => {
    const [isRevealed, setIsRevealed] = useState<boolean>(false);
    const tag = Number(segment.tag_id);
    const style = tagStyle(tag);

    // The description of sensitive expressions is hidden under a spoiler until it is clicked
    const showSpoiler = !!segment.description && tag === TimecodeTag.SENSITIVE_EXPRESSIONS && !isRevealed;

    return (
        <>
            <div className="mt:text-right mt:font-roboto mt:tabular-nums mt:whitespace-nowrap mt:pb-3.5">
                {secondsToTime(segment.start_time)}
                <div className="mt:text-xs mt:font-medium mt:text-white/60">{secondsToTime(segment.end_time)}</div>
            </div>
            <TimelineRail isFirst={isFirst} dotClassName={style?.dot ?? "mt:bg-foreground"} />
            <div className="mt:pb-3.5 mt:space-y-0.5">
                {style && <span className={cn("mt:inline-flex mt:items-center mt:gap-1.5 mt:rounded-full mt:border mt:px-2 mt:py-px mt:text-xs mt:font-medium", style.chip)}>
                    <span className={cn("mt:size-1.5 mt:shrink-0 mt:rounded-full", style.dot)} />
                    {tagLabel(tag)}
                </span>}
                {!!segment.description?.trim() && <div className="mt:leading-normal">
                    <span
                        onClick={() => showSpoiler && setIsRevealed(true)}
                        className={cn(showSpoiler && 'mt:bg-foreground mt-animate-spoiler mt:rounded-sm mt:cursor-pointer')}>{segment.description}</span>
                </div>}
            </div>
        </>
    );
}
