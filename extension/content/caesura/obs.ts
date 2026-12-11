import i18n from "@/lib/i18n";
import { settings } from "@/utils/settings";
import { OBSBackground } from "@/lib/obs/background";
import { OBSSourceAction, OBSSourceRule, OBSType, Scene, SceneItem } from "@/types/obs";
import { SettingsOBSClientNull } from "@/types/settings";
import { renderQuestionDialog } from "../components/question-dialog";
import { debug, errorText, ObsErrorKey } from "../debug/store";

// Connection errors
const OBS_ERRORS: Record<string, ObsErrorKey> = {
    "Missing connection data": "missingData",
    "Failed to connect to OBS Client": "connectFailed",
    "Could not find any of the OBS sources": "noSources",
};

interface SourceTarget {
    scene: Scene;
    item: SceneItem;
    action: OBSSourceAction;
}

export type ObsConnection = ReturnType<typeof createObsConnection>;

/**
 * Connection to OBS and toggling of the user's sources.
 */
export const createObsConnection = () => {
    let client: OBSBackground | null = null;
    let connecting: Promise<boolean> | null = null;
    // Sources resolved from the user's rules at connection time
    let targets: SourceTarget[] = [];

    /**
     * Closes the OBS connection and forgets the client.
     */
    const disconnect = () => {
        if (client) debug.info("obs", "obsDisconnected");
        client?.disconnect();
        client = null;
        targets = [];
        debug.setState({ obs: { status: "off", errorKey: null, error: null, targets: [] } });
    };

    /**
     * Finds the scene items for the user's source rules. Rules whose scene or source no longer exists are skipped.
     */
    const resolveTargets = async (obs: OBSBackground, scenes: Scene[], rules: OBSSourceRule[]) => {
        const found: SourceTarget[] = [];
        const itemsByScene = new Map<string, SceneItem[]>();

        for (const rule of rules) {
            const scene = scenes.find((s) => s.name === rule.sceneName);
            if (!scene) {
                debug.warn("obs", "obsSceneNotFound", { scene: rule.sceneName });
                continue;
            }
            if (!itemsByScene.has(scene.id)) {
                itemsByScene.set(scene.id, await obs.getSceneItems(scene));
            }
            const item = itemsByScene.get(scene.id)!.find((i) => i.name === rule.sourceName);
            if (!item) {
                debug.warn("obs", "obsSourceNotFound", { source: rule.sourceName, scene: rule.sceneName });
                continue;
            }
            found.push({ scene, item, action: rule.action });
        }

        return found;
    };

    const establish = async (): Promise<boolean> => {
        const obsClientSettings: SettingsOBSClientNull = settings.get("obsClient");
        const rules: OBSSourceRule[] = settings.get("obsSourceRules") ?? [];

        disconnect();
        const obs = new OBSBackground();
        debug.setState({ obs: { status: "connecting", errorKey: null, error: null, targets: [] } });
        debug.info("obs", "obsConnecting", { client: obsClientSettings?.type ?? "N/A" });

        try {
            if (!obsClientSettings?.type
                || !obsClientSettings?.host
                || !obsClientSettings?.port
                || !obsClientSettings?.auth) {
                throw new Error("Missing connection data");
            }

            if (!await obs.connect()) {
                throw new Error("Failed to connect to OBS Client");
            }

            debug.info("obs", "obsSocketConnected");

            const scenes = await obs.getScene();
            const sourceTargets = await resolveTargets(obs, scenes, rules);
            if (sourceTargets.length === 0) {
                throw new Error("Could not find any of the OBS sources");
            }

            // Connection lost (OBS closed, network error): forget the client so the next censorship action reconnects instead of failing.
            const dropClient = () => {
                if (client !== obs) return;
                debug.error("obs", "obsConnectionLost");
                disconnect();
                debug.setState({ obs: { status: "error", errorKey: "lost", error: "connection lost", targets: [] } });
            };
            obs.onClose(dropClient);
            obs.onError(dropClient);

            client = obs;
            targets = sourceTargets;
            const names = sourceTargets.map(({ scene, item }) => `${scene.name} > ${item.name}`);
            debug.setState({ obs: { status: "connected", errorKey: null, error: null, targets: names } });
            debug.success("obs", "obsConnected", { found: sourceTargets.length, total: rules.length });
            return true;
        } catch (e) {
            obs.disconnect();
            const error = errorText(e);
            const errorKey = OBS_ERRORS[error] ?? "other";
            debug.setState({ obs: { status: "error", errorKey, error, targets: [] } });
            debug.error("obs", "obsConnectFailed", { reason: i18n.t(`debugConsole.obsError.${errorKey}`) }, error);
            return false;
        }
    };

    /**
     * Establishes a connection to the OBS client, if possible.
     * Concurrent calls share one connection attempt.
     *
     * @param showError Show the connection error dialog on failure.
     * @returns true if connected and at least one configured source was found.
     */
    const connect = (showError: boolean = true): Promise<boolean> => {
        if (!connecting) {
            connecting = establish().finally(() => {
                connecting = null;
            });
        }
        return connecting.then((connected) => {
            if (!connected && showError) showObsConnectionError();
            return connected;
        });
    };

    /**
     * Runs OBS requests, connecting first if needed. If the connection turns out to be lost, reconnects once and retries.
     *
     * @param fn Requests to run with a connected client.
     */
    const withClient = async <T>(fn: (obs: OBSBackground) => Promise<T>): Promise<T> => {
        if (!client) await connect(false);
        if (!client) throw new Error("OBS is not connected");

        try {
            return await fn(client);
        } catch (error) {
            // A timeout means OBS got the request but answered too slowly; only retry lost connections.
            if (error instanceof Error && /timed out/.test(error.message)) {
                debug.error("obs", "obsTimeout", undefined, errorText(error));
                throw error;
            }
            debug.warn("obs", "obsReconnecting", undefined, errorText(error));

            disconnect();
            await connect(false);
            if (!client) throw error;
            return await fn(client);
        }
    };

    /**
     * Applies the user's source rules: while censored, "hide" sources are turned off and "show" sources are turned on; afterwards it is reversed.
     * Connects first if needed. Throws if OBS is unavailable or some source could not be toggled.
     */
    const setSources = (isCensored: boolean): Promise<void> =>
        withClient(async (obs) => {
            if (targets.length === 0) throw new Error("No OBS sources to toggle");

            const results = await Promise.all(targets.map(({ scene, item, action }) =>
                obs.setSceneItemEnabled(scene, item, action === OBSSourceAction.show ? isCensored : !isCensored)
            ));
            if (results.includes(false)) {
                const failed = targets.filter((_, i) => !results[i]).map(({ scene, item }) => `${scene.name} > ${item.name}`);
                debug.error("obs", "obsToggleFailed", { sources: failed.join(", ") });
                throw new Error("Failed to toggle some OBS sources");
            }
        });

    return {
        connect,
        disconnect,
        isConnected: () => client !== null,
        setSources,
    };
};

/**
 * Shows the dialog about a failed or lost OBS connection.
 */
export const showObsConnectionError = () => {
    let obsName: string;
    switch (settings.get("obsClient")?.type) {
        case OBSType.obsstudio:
            obsName = "OBS Studio";
            break;
        case OBSType.streamlabs:
            obsName = "Streamlabs OBS";
            break;
        default:
            obsName = "OBS";
            break;
    }
    renderQuestionDialog({
        sound: true,
        id: "obs-connection-error",
        title: i18n.t("connectionError"),
        description: i18n.t("unableConnectObsOrConnectionLost", { obs: obsName }),
        buttons: [
            {
                text: i18n.t("close"),
                style: "primary",
            },
        ],
    });
};
