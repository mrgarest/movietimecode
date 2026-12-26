import { twitch } from "@/utils/twitch";
import { debug } from "../debug/store";

/**
 * Turns the content classification of the stream on or off and writes the result to the debug journal.
 * @returns true if the classification is changed.
 */
export const changeContentClassification = async (ids: number[], enabled: boolean): Promise<boolean> => {
    const result = await twitch.updateContentClassification({ ids, enabled });

    switch (result) {
        case "changed":
            debug.success("twitch", enabled ? "classificationSet" : "classificationRemoved");
            break;
        case "noTwitch":
            debug.warn("twitch", "chatNoTwitch");
            break;
        case "noPermission":
            debug.warn("twitch", "classificationNoPermission");
            break;
        case "streamOffline":
            debug.info("twitch", "chatStreamOffline");
            break;
        case "failed":
            debug.error("twitch", "classificationFailed");
            break;
    }

    return result === "changed";
};
