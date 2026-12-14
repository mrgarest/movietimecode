import { twitchApi } from "@/api/twitch";
import { account } from "./account";
import { settings } from "./settings";

/**
 * Checks whether the stream has started. The server checks it with the Twitch token of the user it keeps.
 *
 * @returns Promise<boolean>
 */
const isStreamLive = async (): Promise<boolean> => {
  const checkStreamLive = settings.get("checkStreamLive");
  if (!checkStreamLive) return true;

  const data = await twitchApi.streamStatus();
  return data.success && data.is_live;
};

/**
 * Turns the content classification labels on the user's Twitch channel on or off, if the setting is on and the stream is live.
 * @returns true if the labels are changed.
 */
const updateContentClassification = async ({
  ids,
  enabled,
}: {
  ids: number[];
  enabled: boolean;
}): Promise<boolean> => {
  if (ids.length == 0) {
    return false;
  }

  const editTwitchContentClassification = settings.get(
    "editTwitchContentClassification",
  );
  if (!editTwitchContentClassification) return false;

  if (!(await account.get())) return false;

  if (!(await isStreamLive())) {
    return false;
  }

  const data = await twitchApi.contentClassification(enabled, ids);
  return data.success;
};

/**
 * Twitch features of the user's channel.
 */
export const twitch = {
  isStreamLive,
  updateContentClassification,
};
