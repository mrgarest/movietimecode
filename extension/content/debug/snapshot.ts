import { TimecodeAction } from "@/enums/timecode";
import { settings } from "@/utils/settings";
import { getActionForTag } from "../caesura/censorship";
import { TimecodeSegment } from "@/types/timecode";
import { actionName, debug, DebugEntry, DebugState } from "./store";

const VERSION = 1;

/**
 * Exported debug data
 */
export interface DebugSnapshot {
    version: typeof VERSION;
    exportedAt: number;
    extensionVersion: string;
    page: string;
    settings: ReturnType<typeof settingsSnapshot>;
    tagActions: Record<number, TimecodeAction | null>;
    state: DebugState;
    entries: DebugEntry[];
}

/**
 * Exported state with the segments inside the timecode.
 */
type ExportedState = Omit<DebugState, "segments" | "timecode"> & {
    timecode: (Partial<NonNullable<DebugState["timecode"]>> & { segments: TimecodeSegment[] }) | null;
};

type ExportFile = Omit<DebugSnapshot, "state"> & { state: ExportedState };

/**
 * Returns the settings for export without private data.
 */
const settingsSnapshot = () => {
    const obsClient = settings.get("obsClient");
    return {
        timeBuffer: settings.get("timeBuffer"),
        blurPower: settings.get("blurPower"),
        actions: {
            nudity: actionName(settings.get("nudity")),
            sexualContentWithoutNudity: actionName(settings.get("sexualContentWithoutNudity")),
            eroticSounds: actionName(settings.get("eroticSounds")),
            violence: actionName(settings.get("violence")),
            sensitiveExpressions: actionName(settings.get("sensitiveExpressions")),
            useDrugsAlcoholTobacco: actionName(settings.get("useDrugsAlcoholTobacco")),
            prohibitedSymbols: actionName(settings.get("prohibitedSymbols")),
            hotkey: actionName(settings.get("playerContentCensorshipCommand")),
        },
        obs: obsClient
            ? { type: obsClient.type, sourceRules: settings.get("obsSourceRules") }
            : null,
        chatbot: {
            enabled: settings.get("chatbotEnabled"),
            checkStreamLive: settings.get("checkStreamLive"),
        },
    };
};

/**
 * Builds the export data.
 */
const buildExport = (): ExportFile => {
    const state = debug.getState();
    const tagActions: Record<number, TimecodeAction | null> = {};
    for (const segment of state.segments) tagActions[segment.tag_id] = getActionForTag(segment.tag_id);

    return {
        version: VERSION,
        exportedAt: Date.now(),
        extensionVersion: chrome.runtime.getManifest().version,
        page: `${location.hostname}${location.pathname}`,
        settings: settingsSnapshot(),
        tagActions,
        state: exportState(state),
        entries: debug.getEntries(),
    };
};

/**
 * Converts the state for export.
 */
const exportState = ({ segments, timecode, ...rest }: DebugState): ExportedState => ({
    ...rest,
    timecode: timecode || segments.length > 0
        ? { ...timecode, segments: segments.map(({ id, tag_id, start_time, end_time }) => ({ id, tag_id, start_time, end_time })) }
        : null,
});

/**
 * Converts the imported state back.
 */
const importState = (state: Partial<ExportedState> & { segments?: TimecodeSegment[] }): DebugState => {
    const { timecode, segments, ...rest } = state;
    const { segments: timecodeSegments, ...timecodeInfo } = timecode ?? { segments: [] };
    return {
        ...debug.getInitialState(),
        ...rest,
        timecode: timecodeInfo.id !== undefined ? timecodeInfo as DebugState["timecode"] : null,
        segments: timecodeSegments ?? segments ?? [],
    };
};

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Downloads the debug data as a JSON file.
 */
export const exportSnapshot = () => {
    const snapshot = buildExport();
    const date = new Date(snapshot.exportedAt);
    const stamp = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `movietimecode-debug_${stamp}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/**
 * Reads the exported debug file.
 */
export const readSnapshot = async (file: File): Promise<DebugSnapshot> => {
    const data = JSON.parse(await file.text());
    if (typeof data?.version !== "number" || typeof data.exportedAt !== "number" || !data.state || !Array.isArray(data.entries)) {
        throw new Error("Not a Movie Timecode debug export");
    }
    return {
        ...data,
        tagActions: data.tagActions ?? {},
        state: importState(data.state),
    };
};
