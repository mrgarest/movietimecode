import { request } from "./client";
import { ServerResponse } from "@/types/response";
import { StreamStatusResponse, TwitchTokenResponse } from "@/types/twitch";

/**
 * Twitch access token of the user, kept on the server (the chat bot connects to the chat with it).
 */
const token = () => request<TwitchTokenResponse>("/twitch/token");

/**
 * Whether the user's stream is live.
 */
const streamStatus = () => request<StreamStatusResponse>("/twitch/stream/status");

/**
 * Turns content classification labels on the user's Twitch channel on or off.
 */
const contentClassification = (enabled: boolean, ids: number[]) =>
  request<ServerResponse>("/twitch/content-classification", {
    method: "POST",
    body: { enabled, ids },
  });

export const twitchApi = {
  token,
  streamStatus,
  contentClassification,
};
