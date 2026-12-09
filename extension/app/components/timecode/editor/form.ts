import { z } from "zod";
import { FieldPath } from "react-hook-form";
import i18n from "@/lib/i18n";
import { secondsToTimeHMS, timeToseconds } from "@/utils/format";
import { TimecodeEditor } from "@/types/timecode";
import { requiredClassifications } from "./classification";

const timeSchema = z.object({
    hours: z.string().min(1).max(2),
    minutes: z.string().min(1).max(2),
    seconds: z.string().min(1).max(2),
});

/**
 * Form validation scheme
 */
export const formSchema = z.object({
    content_classifications: z.array(z.number()),
    season: z.string(),
    episode: z.string(),
    duration: timeSchema,
    segments: z.array(
        z.object({
            id: z.number().nullable(),
            start_time: timeSchema,
            end_time: timeSchema,
            tag_id: z.string().min(1, {
                message: i18n.t("selectContentTag")
            }),
            description: z.string().max(200, {
                message: i18n.t("maximumLengthTimecodeDescription")
            }),
        })
    ),
});

export type FormValues = z.infer<typeof formSchema>;
export type FormSegment = FormValues["segments"][number];
export type FormTime = FormValues["duration"];
// Fields of the form with hours, minutes and seconds
export type TimeFieldName = "duration" | `segments.${number}.start_time` | `segments.${number}.end_time`;

// The shortest duration that is accepted, in seconds: an episode of a TV series can be much shorter than a movie
const MIN_DURATION = {
    movie: 30 * 60, // 30 minutes
    tv: 5 * 60, // 5 minutes
};

const toSeconds = (time: FormTime): number => timeToseconds(time.hours, time.minutes, time.seconds);

/**
 * A new empty timecode segment.
 */
export const emptySegment = (): FormSegment => ({
    id: null,
    start_time: secondsToTimeHMS(0),
    end_time: secondsToTimeHMS(0),
    tag_id: "",
    description: "",
});

/**
 * Values of an empty form.
 */
export const emptyFormValues = (season: number | null = null, episode: number | null = null): FormValues => ({
    content_classifications: [],
    season: season != null ? String(season) : "",
    episode: episode != null ? String(episode) : "",
    duration: secondsToTimeHMS(0),
    segments: [emptySegment()],
});

/**
 * Form values from the timecode loaded for editing.
 * The Twitch classifications required by the content tags are always selected.
 */
export const toFormValues = (timecode: TimecodeEditor): FormValues => {
    const segments = timecode.segments ?? [];
    return {
        content_classifications: [...new Set([
            ...requiredClassifications(segments),
            ...(timecode.content_classifications || []),
        ])],
        duration: secondsToTimeHMS(timecode.duration || 0),
        season: timecode.season != null ? String(timecode.season) : "",
        episode: timecode.episode != null ? String(timecode.episode) : "",
        segments: segments.map((segment) => ({
            id: segment.id,
            start_time: secondsToTimeHMS(segment.start_time || 0),
            end_time: secondsToTimeHMS(segment.end_time || 0),
            tag_id: segment.tag_id != null ? String(segment.tag_id) : "",
            description: segment.description ?? "",
        })),
    };
};

export interface FormError {
    name: FieldPath<FormValues>;
    message: string;
}

/** Timecode in the format of the server. */
export interface TimecodePayload {
    season?: number;
    episode?: number;
    content_classifications: number[] | null;
    duration: number;
    segments: {
        id: number | null;
        start_time: number;
        end_time: number;
        tag_id: number | null;
        description: string | null;
    }[] | null;
}

/**
 * Checks the form beyond the scheme and converts it to the server format.
 * @returns Errors to show in the form; the payload is valid only if there are none.
 */
export const buildPayload = (values: FormValues, isTv: boolean): { errors: FormError[]; payload: TimecodePayload | null } => {
    const errors: FormError[] = [];
    const duration = toSeconds(values.duration);

    // A too short duration is the only error shown, the rest is checked against it
    if (duration < (isTv ? MIN_DURATION.tv : MIN_DURATION.movie)) {
        return {
            errors: [{ name: "duration", message: i18n.t(isTv ? "movieDurationIsTooShortTv" : "movieDurationIsTooShort") }],
            payload: null,
        };
    }

    // Episode of a TV series
    const season = parseInt(values.season, 10);
    const episode = parseInt(values.episode, 10);
    if (isTv && (!Number.isInteger(season) || season < 0 || !Number.isInteger(episode) || episode < 1)) {
        errors.push({ name: "season", message: i18n.t("enterSeasonEpisode") });
    }

    const segments = values.segments.map((s) => ({
        start: toSeconds(s.start_time),
        end: toSeconds(s.end_time),
        tag_id: s.tag_id === "" ? null : Number(s.tag_id),
        description: s.description.trim(),
    }));

    let isDurationError = false;
    segments.forEach((segment, index) => {
        if (segment.start >= segment.end) {
            errors.push({ name: `segments.${index}.start_time`, message: i18n.t("endTimeStartTimeError") });
        }
        if (segment.end > duration && !isDurationError) {
            isDurationError = true;
            errors.push({
                name: "duration",
                message: i18n.t(isTv ? "durationMovieCannotExceedTimecodesTv" : "durationMovieCannotExceedTimecodes"),
            });
        }

        // Segments with the same tag must not overlap in time
        const overlapIndex = segments.findIndex((other, i) =>
            i !== index && other.tag_id === segment.tag_id && segment.start <= other.end && segment.end >= other.start
        );
        if (overlapIndex !== -1) {
            errors.push({
                name: `segments.${index}.start_time`,
                message: i18n.t("timeCoincidesWithTimecodeIndex", { index: overlapIndex + 1 }),
            });
        }
    });

    if (errors.length > 0) return { errors, payload: null };

    return {
        errors,
        payload: {
            ...(isTv ? { season, episode } : {}),
            content_classifications: values.content_classifications.length > 0 ? values.content_classifications : null,
            duration,
            segments: segments.length > 0
                ? segments.map((segment, index) => ({
                    id: values.segments[index].id,
                    start_time: segment.start,
                    end_time: segment.end,
                    tag_id: segment.tag_id,
                    description: segment.description === "" ? null : segment.description,
                }))
                : null,
        },
    };
};
