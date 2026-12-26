import { User } from "@/types/user";
import { TwitchPermission } from "@/enums/twitch";
import { settings } from "./settings";

/**
 * Logs the user in via the site (the background script opens the window of the login).
 * @param permission Twitch permission the user asks for.
 * @returns true if the user is logged in.
 */
const login = async (permission?: TwitchPermission): Promise<boolean> => {
  try {
    return (await chrome.runtime.sendMessage({ type: "login", permission })) === true;
  } catch {
    return false;
  }
};

/**
 * Log out of the system.
 */
const logout = async () => await chrome.storage.local.remove(["user", "grantedTwitchPermissions"]);

/**
 * Receives user data. The access token is refreshed by the background script.
 * @returns A user object of type User or undefined if the user is not found.
 */
const get = async (): Promise<User | undefined> => {
  const user = await settings.getAsync("user");

  // The user of the old login, without a refresh token, is logged out at the update of the extension
  if (!user?.refreshToken) return undefined;

  return user;
};

/**
 * Generates and stores a unique device token if it doesn't already exist.
 *
 * @returns Promise<string> - The device token.
 */
const deviceToken = async (): Promise<string> => {
  let token = await settings.getAsync("deviceToken");
  if (token) return token;

  token = Array.from(crypto.getRandomValues(new Uint8Array(18)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  settings.set({ deviceToken: token });

  return token;
};

export const account = {
  login,
  logout,
  get,
  deviceToken,
};
