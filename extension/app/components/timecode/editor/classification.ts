import { TimecodeTag } from "@/enums/timecode";
import { TwitchContentClassification } from "@/enums/twitch";

/**
 * Content classification labels of Twitch that can be chosen for a timecode.
 */
export const TWITCH_CLASSIFICATIONS: { id: TwitchContentClassification; label: string }[] = [
    { id: TwitchContentClassification.POLITICS_AND_SENSITIVE_SOCIAL_ISSUES, label: "politicsAndSensitiveSocialIssues" },
    { id: TwitchContentClassification.DRUGS_INTOXICATION_TOBACCO, label: "drugsIntoxicationTobacco" },
    { id: TwitchContentClassification.GAMBLING, label: "gambling" },
    { id: TwitchContentClassification.PROFANITY_VULGARITY, label: "profanityVulgarity" },
    { id: TwitchContentClassification.SEXUAL_THEMES, label: "sexualThemes" },
    { id: TwitchContentClassification.VIOLENT_GRAPHIC, label: "violentGraphic" },
];

/**
 * Twitch classification required by a content tag of the timecode.
 */
export const classificationForTag = (tagId: TimecodeTag): TwitchContentClassification | null => {
    switch (tagId) {
        case TimecodeTag.NUDITY:
        case TimecodeTag.SEXUAL_CONTENT_WITHOUT_NUDITY:
        case TimecodeTag.EROTIC_SOUNDS:
            return TwitchContentClassification.SEXUAL_THEMES;
        case TimecodeTag.VIOLENCE:
            return TwitchContentClassification.VIOLENT_GRAPHIC;
        case TimecodeTag.SENSITIVE_EXPRESSIONS:
            return TwitchContentClassification.PROFANITY_VULGARITY;
        case TimecodeTag.USE_DRUGS_ALCOHOL_TOBACCO:
            return TwitchContentClassification.DRUGS_INTOXICATION_TOBACCO;
        default:
            return null;
    }
};

/**
 * Classifications required by the tags of the segments; the user cannot turn them off.
 */
export const requiredClassifications = (segments: { tag_id: TimecodeTag | string | null }[]): number[] => {
    const ids = new Set<number>();
    for (const segment of segments) {
        const id = classificationForTag(Number(segment.tag_id));
        if (id !== null) ids.add(id);
    }
    return Array.from(ids);
};

/**
 * Selected classifications after the required ones changed: the required ones are added, the ones that are no longer required are unchecked, the user's own choice stays.
 */
export const syncSelected = (selected: number[], previousRequired: number[], required: number[]): number[] => {
    const kept = selected.filter((id) => required.includes(id) || !previousRequired.includes(id));
    return Array.from(new Set([...kept, ...required]));
};
