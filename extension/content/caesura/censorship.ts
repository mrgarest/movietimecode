import { TimecodeAction, TimecodeTag } from "@/enums/timecode";
import { TimecodeSegment } from "@/types/timecode";
import { settings } from "@/utils/settings";
import { playAlertSound } from "@/utils/alert";
import { log } from "@/utils/log";
import { PlayerController } from "@/utils/player-controller";
import { ObsConnection, showObsConnectionError } from "./obs";

/**
 * Actions assigned to the timecode categories.
 */
const segmentActions = (): TimecodeAction[] => [
    settings.get("nudity"),
    settings.get("sexualContentWithoutNudity"),
    settings.get("eroticSounds"),
    settings.get("violence"),
    settings.get("sensitiveExpressions"),
    settings.get("useDrugsAlcoholTobacco"),
    settings.get("prohibitedSymbols"),
];

/**
 * Determines the censorship action based on the provided timecode tag.
 * @returns The action assigned in the settings, or null if the tag is not supported.
 */
const getActionForTag = (tag: TimecodeTag): TimecodeAction | null => {
    switch (tag) {
        case TimecodeTag.NUDITY:
            return settings.get("nudity");
        case TimecodeTag.SEXUAL_CONTENT_WITHOUT_NUDITY:
            return settings.get("sexualContentWithoutNudity");
        case TimecodeTag.VIOLENCE:
            return settings.get("violence");
        case TimecodeTag.SENSITIVE_EXPRESSIONS:
            return settings.get("sensitiveExpressions");
        case TimecodeTag.USE_DRUGS_ALCOHOL_TOBACCO:
            return settings.get("useDrugsAlcoholTobacco");
        case TimecodeTag.PROHIBITED_SYMBOLS:
            return settings.get("prohibitedSymbols");
        case TimecodeTag.EROTIC_SOUNDS:
            return settings.get("eroticSounds");
        default:
            return null;
    }
};

const ALL_ACTIONS = Object.values(TimecodeAction).filter((v) => typeof v === "number") as TimecodeAction[];

interface ActionParams {
    isCensored: boolean;
    time: number;
    action: TimecodeAction;
    segment: TimecodeSegment;
}

export type Censorship = ReturnType<typeof createCensorship>;

/**
 * Censorship of the player by the timecode segments, and manual censorship by the hotkey.
 */
export const createCensorship = ({ player, obs }: { player: PlayerController; obs: ObsConnection }) => {
    let isEnabled = false;
    let segments: TimecodeSegment[] = [];
    let lastTime = 0;
    // The active segment for each action
    const activeActions = new Map<TimecodeAction, TimecodeSegment | null>();
    // Censorship turned on by the hotkey, while it is on, the timecodes do not change the same action
    const manual = { blur: false, hide: false, obsSourceToggle: false };
    let isHotkeyRunning = false;

    const usesObs = (): boolean => segmentActions().includes(TimecodeAction.obsSourceToggle);

    /**
     * Performs a censorship action for the player depending on the action type.
     */
    const applyAction = async ({ isCensored, time, action, segment }: ActionParams) => {
        switch (action) {
            case TimecodeAction.blur:
                if (manual.blur) return;
                player.setBlur(isCensored, settings.get("blurPower"));
                break;
            case TimecodeAction.hide:
                if (manual.hide) return;
                player.setVisible(!isCensored);
                break;
            case TimecodeAction.mute:
                if (isCensored) player.mute();
                else player.unmute();
                break;
            case TimecodeAction.pause:
                if (!isCensored) break;
                player.pause();
                playAlertSound();
                break;
            case TimecodeAction.skip:
                if (isCensored && segment.end_time) player.seek(segment.end_time + 1);
                break;
            case TimecodeAction.obsSourceToggle:
                if (manual.obsSourceToggle) return;
                try {
                    await obs.setSources(isCensored);
                } catch (error) {
                    handleObsFailure(error, { isCensored, time, action, segment });
                    return;
                }
                break;
            default:
                break;
        }

        log.censorshipAction({ isCensored, time, segment, action });
    };

    /**
     * Logs a failed OBS action, pauses the movie if the content could not be hidden and shows the connection error dialog.
     */
    const handleObsFailure = (error: unknown, { isCensored, time, action, segment }: ActionParams) => {
        if (import.meta.env.DEV) console.error(`catch ${action}: `, error);
        log.censorshipAction({ error: true, isCensored, time, segment, action });
        if (isCensored) {
            // Fallback: OBS could not hide the content, so stop the movie
            applyAction({ isCensored, time, action: TimecodeAction.pause, segment });
        }
        showObsConnectionError();
    };

    /**
     * Starts censorship by the segments of the selected timecode.
     */
    const start = (newSegments: TimecodeSegment[]) => {
        segments = newSegments;
        isEnabled = true;
        if (usesObs()) obs.connect();
    };

    /**
     * Turns censorship off and undoes the active actions.
     */
    const stop = () => {
        activeActions.forEach((segment, action) => {
            if (segment) applyAction({ isCensored: false, time: lastTime, action, segment });
        });
        activeActions.clear();
        isEnabled = false;
        segments = [];
        obs.disconnect();
    };

    /**
     * Turns the actions on and off for the current player time.
     */
    const handleTime = (time: number) => {
        lastTime = time;
        if (!isEnabled || segments.length == 0) return;

        const timeBuffer: number = settings.get("timeBuffer");

        // Which actions must be active now, and by which segment
        const nextActions = new Map<TimecodeAction, TimecodeSegment>();
        for (const segment of segments) {
            if (time < segment.start_time - timeBuffer || time >= segment.end_time + timeBuffer) continue;
            const action = getActionForTag(segment.tag_id);
            if (action !== null && !nextActions.has(action)) nextActions.set(action, segment);
        }

        for (const action of ALL_ACTIONS) {
            const active = activeActions.get(action) || null;
            const target = nextActions.get(action) || null;

            if (active === null && target !== null) {
                // The action begins
                activeActions.set(action, target);
                applyAction({ isCensored: true, time, action, segment: target });
            } else if (active !== null && target === null) {
                // The action ends
                applyAction({ isCensored: false, time, action, segment: active });
                activeActions.set(action, null);
            } else if (active !== null && target !== null && active.id !== target.id) {
                // The action continues with another segment (e.g. one skip has ended and another has begun)
                activeActions.set(action, target);
            }
        }
    };

    /**
     * Connects or disconnects OBS after the settings changed: it is needed only while censoring with an OBS action.
     */
    const syncObs = () => {
        if (!usesObs()) {
            if (obs.isConnected()) obs.disconnect();
        } else if (isEnabled && !obs.isConnected()) {
            obs.connect();
        }
    };

    /**
     * Turns manual censorship on or off by the hotkey, with the action chosen in the settings.
     */
    const toggleManual = async () => {
        if (isHotkeyRunning) return;
        isHotkeyRunning = true;

        switch (settings.get("playerContentCensorshipCommand")) {
            case TimecodeAction.blur:
                // Blur from a timecode is removed by the first press
                manual.blur = player.isBlurred() ? false : !manual.blur;
                player.setBlur(manual.blur, settings.get("blurPower"));
                break;
            case TimecodeAction.hide:
                manual.hide = !player.isVisible() ? false : !manual.hide;
                player.setVisible(!manual.hide);
                break;
            case TimecodeAction.obsSourceToggle: {
                const enable = !manual.obsSourceToggle;
                try {
                    await obs.setSources(enable);
                    manual.obsSourceToggle = enable;
                } catch (error) {
                    if (import.meta.env.DEV) console.error("Hotkey obs error:", error);
                    player.pause();
                    manual.obsSourceToggle = false;
                    showObsConnectionError();
                }
                break;
            }
            default:
                break;
        }

        isHotkeyRunning = false;
    };

    return { start, stop, handleTime, syncObs, toggleManual };
};
