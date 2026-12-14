import i18n from "@/lib/i18n";
import { TimecodeAction, TimecodeTag } from "@/enums/timecode";
import { TimecodeSegment } from "@/types/timecode";
import { secondsToTime } from "@/utils/format";
import { settings } from "@/utils/settings";

export type DebugScope = "page" | "player" | "censorship" | "obs" | "chatbot" | "hotkey";
export type DebugLevel = "info" | "success" | "warn" | "error";
type Params = Record<string, string | number>;

export interface DebugEntry {
    id: number;
    at: number;
    playerTime: number;
    level: DebugLevel;
    scope: DebugScope;
    key: string;
    message: string;
    data?: unknown;
}

/** OBS connection error. */
export type ObsErrorKey = "missingData" | "connectFailed" | "noSources" | "lost" | "other";

/** Chat bot disconnect reason. */
export type ChatbotReason = "disabled" | "stopped" | "noTwitch" | "twitchTokenFailed" | "streamOffline" | "connectFailed" | "closed" | "error";

/**
 * State of the modules shown in the debug console.
 */
export interface DebugState {
    site: string | null;
    playerFound: boolean | null;
    movie: { id?: number; title?: string; originalTitle?: string; year?: number | null } | null;
    playerTime: number;
    lastTimeEventAt: number | null;
    censorshipEnabled: boolean;
    segments: TimecodeSegment[];
    activeActions: Partial<Record<TimecodeAction, number>>;
    timecode: { id: number; author: string; season: number | null; episode: number | null } | null;
    hotkey: { blur: boolean; hide: boolean; obsSourceToggle: boolean };
    obs: {
        status: "off" | "connecting" | "connected" | "error";
        errorKey: ObsErrorKey | null;
        error: string | null;
        targets: string[];
    };
    chatbot: {
        status: "idle" | "connecting" | "connected" | "off" | "error";
        reason: ChatbotReason | null;
    };
}

// Maximum number of journal entries
const MAX_ENTRIES = 1000;

const initialState = (): DebugState => ({
    site: null,
    playerFound: null,
    movie: null,
    playerTime: 0,
    lastTimeEventAt: null,
    censorshipEnabled: false,
    segments: [],
    activeActions: {},
    timecode: null,
    hotkey: { blur: false, hide: false, obsSourceToggle: false },
    obs: { status: "off", errorKey: null, error: null, targets: [] },
    chatbot: { status: "idle", reason: null },
});

let entries: DebugEntry[] = [];
let state: DebugState = initialState();
let nextId = 1;
type Seek = (seconds: number, logged?: boolean) => void;

let seekPlayer: Seek | null = null;
const listeners = new Set<() => void>();

let isNotifyScheduled = false;

// The journal is started once the control bar, which opens it, is mounted
let isStarted = false;

/**
 * Notifies the subscribers once after the current task.
 */
const notify = () => {
    if (isNotifyScheduled) return;
    isNotifyScheduled = true;
    queueMicrotask(() => {
        isNotifyScheduled = false;
        listeners.forEach((listener) => listener());
    });
};

const CONSOLE_METHOD: Record<DebugLevel, "log" | "warn" | "error"> = {
    info: "log",
    success: "log",
    warn: "warn",
    error: "error",
};

/**
 * Mirrors the entry to the browser console in debug mode.
 */
const mirror = (entry: DebugEntry) => {
    if (!import.meta.env.DEV && !settings.get("debugMode")) return;
    const args: unknown[] = [`[MT:${entry.scope}] ${entry.message}`];
    if (entry.data !== undefined) args.push(entry.data);
    console[CONSOLE_METHOD[entry.level]](...args);
};

/**
 * Adds an entry to the journal. Before the start, the entries are only kept in memory.
 */
const add = (level: DebugLevel, scope: DebugScope, key: string, params?: Params, data?: unknown) => {
    const message = i18n.t(`debugLog.${key}`, params);
    const entry: DebugEntry = { id: nextId++, at: Date.now(), playerTime: state.playerTime, level, scope, key, message, data };
    entries = [...entries.slice(-(MAX_ENTRIES - 1)), entry];
    if (!isStarted) return;
    mirror(entry);
    notify();
};

/**
 * Debug journal and state.
 */
export const debug = {
    /**
     * Starts the journal: mirrors the entries kept before the start and the next ones.
     */
    start: () => {
        if (isStarted) return;
        isStarted = true;
        entries.forEach(mirror);
        notify();
    },

    info: (scope: DebugScope, key: string, params?: Params, data?: unknown) => add("info", scope, key, params, data),
    success: (scope: DebugScope, key: string, params?: Params, data?: unknown) => add("success", scope, key, params, data),
    warn: (scope: DebugScope, key: string, params?: Params, data?: unknown) => add("warn", scope, key, params, data),
    error: (scope: DebugScope, key: string, params?: Params, data?: unknown) => add("error", scope, key, params, data),

    /**
     * Merges the values into the state.
     */
    setState: (values: Partial<DebugState>) => {
        state = { ...state, ...values };
        notify();
    },

    /**
     * Updates the player time.
     */
    setPlayerTime: (seconds: number) => {
        state = { ...state, playerTime: seconds, lastTimeEventAt: Date.now() };
        notify();
    },

    /**
     * Sets the player seek function.
     */
    setSeek: (seek: Seek) => {
        seekPlayer = seek;
        notify();
    },
    getSeek: () => seekPlayer,

    getState: () => state,
    getInitialState: initialState,
    getEntries: () => entries,

    clear: () => {
        entries = [];
        notify();
    },

    subscribe: (listener: () => void) => {
        listeners.add(listener);
        return () => {
            listeners.delete(listener);
        };
    },
};

/**
 * Returns the technical name of the action.
 */
export const actionName = (action: TimecodeAction | null | undefined): string =>
    action == null ? "none" : (TimecodeAction[action] ?? String(action));

const ACTION_LABEL_KEYS: Record<TimecodeAction, string> = {
    [TimecodeAction.noAction]: "inaction",
    [TimecodeAction.blur]: "blur",
    [TimecodeAction.hide]: "hide",
    [TimecodeAction.skip]: "skip",
    [TimecodeAction.mute]: "mute",
    [TimecodeAction.pause]: "pause",
    [TimecodeAction.obsSourceToggle]: "obsSourceToggle",
};

/**
 * Returns the localized name of the action.
 */
export const actionLabel = (action: TimecodeAction | null | undefined): string =>
    action == null ? i18n.t("inaction") : i18n.t(ACTION_LABEL_KEYS[action] ?? "inaction");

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
 * Returns the localized name of the tag.
 */
export const tagLabel = (tag: number): string =>
    TAG_LABEL_KEYS[tag as TimecodeTag] ? i18n.t(TAG_LABEL_KEYS[tag as TimecodeTag]) : String(tag);

/**
 * Returns the time range of the segment.
 */
export const segmentRange = (segment: TimecodeSegment): string =>
    `${secondsToTime(segment.start_time)} – ${secondsToTime(segment.end_time)}`;

/**
 * Returns the segments sorted by start time.
 */
export const sortedSegments = (segments: TimecodeSegment[]) => [...segments].sort((a, b) => a.start_time - b.start_time);

/**
 * Returns the 1-based number of the segment.
 */
export const segmentNumber = (segment: TimecodeSegment): number =>
    sortedSegments(state.segments).findIndex((s) => s.id === segment.id) + 1;

/**
 * Returns the segment parameters for journal messages.
 */
export const segmentParams = (segment: TimecodeSegment) => ({
    id: segment.id,
    number: segmentNumber(segment),
    tag: tagLabel(segment.tag_id),
    range: segmentRange(segment),
});

/**
 * Converts an error to a string.
 */
export const errorText = (error: unknown): string =>
    error instanceof Error ? error.message : String(error);
