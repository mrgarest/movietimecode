import { request } from "./client";
import { ServerResponse } from "@/types/response";

export interface ExtensionAuthResponse extends ServerResponse {
  id: number;
  role_id: number;
  username: string;
  picture?: string | null;
  access_token: string;
  expires_at?: number | null;
  twitch?: {
    access_token?: string | null;
    refresh_token?: string | null;
    expires_at?: number | null;
  } | null;
}

/**
 * Exchanges the one-time code from the site's login page for the user's access token.
 */
const extension = (id: number, token: string) =>
  request<ExtensionAuthResponse>("/auth/extension", { method: "POST", body: { id, token } });

export const authApi = {
  extension,
};
