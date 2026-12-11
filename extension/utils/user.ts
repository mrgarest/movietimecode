import { goToTab } from "./navigation";
import { User } from "@/types/user";
import { settings } from "./settings";

/**
 * Opens a new tab for authorization.
 */
export const login = () =>
  goToTab({ url: `${import.meta.env.VITE_APP_SITE}/login/extension` });

/**
 * Log out of the system.
 */
export const logout = async () => await chrome.storage.local.remove("user");

/**
 * Receives user data.
 * @returns A user object of type User or undefined if the user is not found.
 */
export const getUser = async (): Promise<User | undefined> => {
  const user = await settings.getAsync("user");

  if (
    !user ||
    (user.expiresAt && Math.floor(Date.now() / 1000) >= user.expiresAt)
  ) {
    return undefined;
  }

  return user;
};

/**
 * Generates and stores a unique device token if it doesn't already exist.
 *
 * @returns Promise<string> - The device token.
 */
export const getDeviceToken = async (): Promise<string> => {
  let deviceToken = await settings.getAsync("deviceToken");
  if (deviceToken) return deviceToken;

  deviceToken = Array.from(crypto.getRandomValues(new Uint8Array(18)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  settings.set({ deviceToken });

  return deviceToken;
};
