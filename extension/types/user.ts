import { TwitchPermission } from "@/enums/twitch";
import { ServerResponse } from "./response";

export interface UserResponse extends ServerResponse {
  id: number;
  role_id: number;
  username: string;
  picture: string | null;
  twitch_permissions?: TwitchPermission[];
}

export interface User {
  id: number;
  roleId: number;
  username: string;
  picture?: string | null;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}
