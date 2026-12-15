import i18n from "@/lib/i18n";
import { TimecodeTag } from "@/enums/timecode";

/**
 * Translation keys of the content tags.
 */
const TAG_LABEL_KEYS: Record<TimecodeTag, string> = {
    [TimecodeTag.NUDITY]: "nudity",
    [TimecodeTag.VIOLENCE]: "violence",
    [TimecodeTag.SENSITIVE_EXPRESSIONS]: "sensitiveExpressions",
    [TimecodeTag.SEXUAL_CONTENT_WITHOUT_NUDITY]: "sexualContentWithoutNudity",
    [TimecodeTag.USE_DRUGS_ALCOHOL_TOBACCO]: "useDrugsAlcoholTobacco",
    [TimecodeTag.PROHIBITED_SYMBOLS]: "prohibitedSymbols",
    [TimecodeTag.EROTIC_SOUNDS]: "eroticSounds",
};

/**
 * Colors of the content tags.
 */
export const TAG_STYLES: Record<TimecodeTag, { chip: string; dot: string; text: string }> = {
    [TimecodeTag.NUDITY]: { chip: "mt:bg-orange-500/15 mt:border-orange-500/25 mt:text-orange-400", dot: "mt:bg-orange-400", text: "mt:text-orange-400" },
    [TimecodeTag.SEXUAL_CONTENT_WITHOUT_NUDITY]: { chip: "mt:bg-amber-500/15 mt:border-amber-500/25 mt:text-amber-400", dot: "mt:bg-amber-400", text: "mt:text-amber-400" },
    [TimecodeTag.EROTIC_SOUNDS]: { chip: "mt:bg-yellow-500/15 mt:border-yellow-500/25 mt:text-yellow-400", dot: "mt:bg-yellow-400", text: "mt:text-yellow-400" },
    [TimecodeTag.VIOLENCE]: { chip: "mt:bg-red-500/15 mt:border-red-500/25 mt:text-red-400", dot: "mt:bg-red-400", text: "mt:text-red-400" },
    [TimecodeTag.SENSITIVE_EXPRESSIONS]: { chip: "mt:bg-fuchsia-500/15 mt:border-fuchsia-500/25 mt:text-fuchsia-400", dot: "mt:bg-fuchsia-400", text: "mt:text-fuchsia-400" },
    [TimecodeTag.USE_DRUGS_ALCOHOL_TOBACCO]: { chip: "mt:bg-blue-500/15 mt:border-blue-500/25 mt:text-blue-400", dot: "mt:bg-blue-400", text: "mt:text-blue-400" },
    [TimecodeTag.PROHIBITED_SYMBOLS]: { chip: "mt:bg-indigo-500/15 mt:border-indigo-500/25 mt:text-indigo-400", dot: "mt:bg-indigo-400", text: "mt:text-indigo-400" },
};

/**
 * Colors of the tag, undefined for an unknown tag.
 */
export const tagStyle = (tag: number) => TAG_STYLES[tag as TimecodeTag] as typeof TAG_STYLES[TimecodeTag] | undefined;

/**
 * Returns the localized name of the tag.
 */
export const tagLabel = (tag: number): string =>
    TAG_LABEL_KEYS[tag as TimecodeTag] ? i18n.t(TAG_LABEL_KEYS[tag as TimecodeTag]) : String(tag);
