import { request } from "./client";
import { ServerResponse } from "@/types/response";
import { StreamStatusResponse, TwitchTokenResponse } from "@/types/twitch";

// Twitch tokens always go in the body: a URL with a query ends up in the server logs

/**
 * New Twitch access token by the refresh token.
 */
const refreshToken = (token: string) =>
  request<TwitchTokenResponse>("/twitch/token", {
    method: "POST",
    body: { grant_type: "refresh_token", refresh_token: token },
  });

/**
 * Whether the user's stream is live.
 */
const streamStatus = (accessToken: string) =>
  request<StreamStatusResponse>("/twitch/stream/status", {
    method: "POST",
    body: { access_token: accessToken },
  });

/**
 * Turns content classification labels on the user's Twitch channel on or off.
 */
const contentClassification = (accessToken: string, enabled: boolean, ids: number[]) =>
  request<ServerResponse>("/twitch/content-classification", {
    method: "POST",
    body: { access_token: accessToken, enabled, ids },
  });

export const twitchApi = {
  refreshToken,
  streamStatus,
  contentClassification,
};
