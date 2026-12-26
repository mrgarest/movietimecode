import { twitchApi } from "@/api/twitch";
import { TwitchPermission } from "@/enums/twitch";
import { account } from "./account";
import { settings } from "./settings";

/**
 * Whether the logged in user has granted the permission of Twitch.
 */
const isGranted = (permission: TwitchPermission): boolean =>
  settings.get("grantedTwitchPermissions")?.includes(permission) ?? true;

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

/** Result of the change of the content classification; "skipped" means the setting is off or there are no labels. */
export type ContentClassificationResult =
  | "changed"
  | "skipped"
  | "noTwitch"
  | "noPermission"
  | "streamOffline"
  | "failed";

/**
 * Turns the content classification labels on the user's Twitch channel on or off, if the setting is on and the stream is live.
 */
const updateContentClassification = async ({
  ids,
  enabled,
}: {
  ids: number[];
  enabled: boolean;
}): Promise<ContentClassificationResult> => {
  if (ids.length == 0) {
    return "skipped";
  }

  const editTwitchContentClassification = settings.get(
    "editTwitchContentClassification",
  );
  if (!editTwitchContentClassification) return "skipped";

  if (!(await account.get())) return "noTwitch";
  if (!isGranted(TwitchPermission.BROADCAST)) return "noPermission";

  if (!(await isStreamLive())) {
    return "streamOffline";
  }

  const data = await twitchApi.contentClassification(enabled, ids);
  return data.success ? "changed" : "failed";
};

/**
 * Twitch features of the user's channel.
 */
export const twitch = {
  isGranted,
  isStreamLive,
  updateContentClassification,
};
