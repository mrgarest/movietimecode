import { TimecodeAction, TimecodeTag } from "@/enums/timecode";
import { TimecodeSegment } from "@/types/timecode";
import { settings } from "@/utils/settings";
import { playAlertSound } from "@/utils/alert";
import { secondsToTime } from "@/utils/format";
import { actionLabel, debug, errorText, segmentParams } from "../debug/store";
import type { PlayerDriver } from "@/types/player";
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
export const getActionForTag = (tag: TimecodeTag): TimecodeAction | null => {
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
export const createCensorship = ({ player, obs }: { player: PlayerDriver; obs: ObsConnection }) => {
    let isEnabled = false;
    let segments: TimecodeSegment[] = [];
    let lastTime = 0;
    // The active segment for each action
    const activeActions = new Map<TimecodeAction, TimecodeSegment | null>();
    // Censorship turned on by the hotkey, while it is on, the timecodes do not change the same action
    const hotkey = { blur: false, hide: false, obsSourceToggle: false };
    let isHotkeyRunning = false;

    const usesObs = (): boolean => segmentActions().includes(TimecodeAction.obsSourceToggle);

    /**
     * Updates the debug state.
     */
    const syncDebugState = () => {
        const active: Partial<Record<TimecodeAction, number>> = {};
        activeActions.forEach((segment, action) => {
            if (segment) active[action] = segment.id;
        });
        debug.setState({ censorshipEnabled: isEnabled, segments, activeActions: active, hotkey: { ...hotkey } });
    };

    /**
     * Checks that the action was applied to the player.
     */
    const verifyAction = (action: TimecodeAction, isCensored: boolean): boolean | null => {
        switch (action) {
            case TimecodeAction.blur:
                return player.isBlurred() === isCensored;
            case TimecodeAction.hide:
                return player.isVisible() === !isCensored;
            default:
                return null;
        }
    };

    /**
     * Performs a censorship action for the player depending on the action type.
     */
    const applyAction = async ({ isCensored, time, action, segment }: ActionParams) => {
        switch (action) {
            case TimecodeAction.blur:
                if (hotkey.blur) {
                    debug.info("censorship", "actionHeldByHotkey", { action: actionLabel(action) });
                    return;
                }
                player.setBlur(isCensored, settings.get("blurPower"));
                break;
            case TimecodeAction.hide:
                if (hotkey.hide) {
                    debug.info("censorship", "actionHeldByHotkey", { action: actionLabel(action) });
                    return;
                }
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
                if (isCensored && segment.end_time) {
                    player.seek(segment.end_time + 1);
                    debug.info("censorship", "skipSeek", { time: secondsToTime(segment.end_time + 1) });
                }
                break;
            case TimecodeAction.obsSourceToggle:
                if (hotkey.obsSourceToggle) {
                    debug.info("censorship", "actionHeldByHotkey", { action: actionLabel(action) });
                    return;
                }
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

        const verified = verifyAction(action, isCensored);
        const params = { action: actionLabel(action), ...segmentParams(segment), time: secondsToTime(time) };
        if (verified === false) {
            debug.error("censorship", isCensored ? "actionStartNotApplied" : "actionEndNotApplied", params);
        } else {
            debug.success("censorship", isCensored ? "actionStart" : "actionEnd", params);
        }
    };

    /**
     * Logs a failed OBS action, pauses the movie if the content could not be hidden and shows the connection error dialog.
     */
    const handleObsFailure = (error: unknown, { isCensored, time, action, segment }: ActionParams) => {
        // Fallback: OBS could not hide the content, so stop the movie
        if (isCensored) applyAction({ isCensored, time, action: TimecodeAction.pause, segment });
        showObsConnectionError();

        debug.error("censorship", isCensored ? "actionStartFailed" : "actionEndFailed", { action: actionLabel(action), ...segmentParams(segment), time: secondsToTime(time), error: errorText(error) });
        if (isCensored) debug.warn("censorship", "obsFallbackPause");
    };

    /**
     * Starts censorship by the segments of the selected timecode.
     */
    const start = (newSegments: TimecodeSegment[]) => {
        segments = newSegments;
        isEnabled = true;
        syncDebugState();
        debug.success("censorship", "censorshipOn", { count: newSegments.length, buffer: settings.get("timeBuffer") });
        const skipped = newSegments.filter((segment) => {
            const action = getActionForTag(segment.tag_id);
            return action === null || action === TimecodeAction.noAction;
        });
        if (skipped.length > 0) {
            debug.warn("censorship", "segmentsWithoutAction", { count: skipped.length });
        }
        if (newSegments.length === 0) debug.warn("censorship", "noSegments");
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
        syncDebugState();
        debug.setState({ timecode: null });
        debug.info("censorship", "censorshipOff");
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

        const continued: [TimecodeAction, TimecodeSegment][] = [];
        let isChanged = false;
        for (const action of ALL_ACTIONS) {
            const active = activeActions.get(action) || null;
            const target = nextActions.get(action) || null;

            if (active === null && target !== null) {
                // The action begins
                activeActions.set(action, target);
                applyAction({ isCensored: true, time, action, segment: target });
                isChanged = true;
            } else if (active !== null && target === null) {
                // The action ends
                applyAction({ isCensored: false, time, action, segment: active });
                activeActions.set(action, null);
                isChanged = true;
            } else if (active !== null && target !== null && active.id !== target.id) {
                // The action continues with another segment (e.g. one skip has ended and another has begun)
                activeActions.set(action, target);
                continued.push([action, target]);
                isChanged = true;
            }
        }

        if (!isChanged) return;
        syncDebugState();
        for (const [action, segment] of continued) {
            debug.info("censorship", "actionContinues", { action: actionLabel(action), ...segmentParams(segment) });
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
        if (isHotkeyRunning) {
            debug.warn("hotkey", "hotkeyBusy");
            return;
        }
        isHotkeyRunning = true;

        const command = settings.get("playerContentCensorshipCommand");
        switch (command) {
            case TimecodeAction.blur:
                // Blur from a timecode is removed by the first press
                hotkey.blur = player.isBlurred() ? false : !hotkey.blur;
                player.setBlur(hotkey.blur, settings.get("blurPower"));
                break;
            case TimecodeAction.hide:
                hotkey.hide = !player.isVisible() ? false : !hotkey.hide;
                player.setVisible(!hotkey.hide);
                break;
            case TimecodeAction.obsSourceToggle: {
                const enable = !hotkey.obsSourceToggle;
                try {
                    await obs.setSources(enable);
                    hotkey.obsSourceToggle = enable;
                } catch (error) {
                    player.pause();
                    hotkey.obsSourceToggle = false;
                    showObsConnectionError();
                    debug.error("hotkey", "hotkeyObsFailed", { error: errorText(error) });
                }
                break;
            }
            default:
                debug.warn("hotkey", "hotkeyNoAction");
                break;
        }

        syncDebugState();
        const isOn = command === TimecodeAction.blur ? hotkey.blur
            : command === TimecodeAction.hide ? hotkey.hide
                : command === TimecodeAction.obsSourceToggle ? hotkey.obsSourceToggle : null;
        if (isOn !== null) debug.info("hotkey", isOn ? "hotkeyOn" : "hotkeyOff", { action: actionLabel(command) });
        isHotkeyRunning = false;
    };

    return { start, stop, handleTime, syncObs, toggleManual };
};
