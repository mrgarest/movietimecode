import { User } from "@/types/user";
import { TwitchPermission } from "@/enums/twitch";
import { settings } from "@/utils/settings";
import { account } from "@/utils/account";
import { apiUrl } from "@/api/client";
import { fetchServer } from "@/api/server";

/**
 * Login of the extension: OAuth2 Authorization Code with PKCE against the site.
 *
 * Works only in the background script: chrome.identity is not available in content scripts.
 */

// Address of the site, without the slash at the end
const SITE_URL = import.meta.env.VITE_APP_SITE.replace(/\/+$/, "");
const CLIENT_ID = import.meta.env.VITE_OAUTH_CLIENT_ID;
// What the token of the extension may do: TokenScope on the server
const SCOPE = "user:read timecodes:read timecodes:write twitch:manage";
// The token is refreshed a minute before it expires
const REFRESH_MARGIN = 60;

interface TokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
}

/**
 * Result of a request to the token endpoint: "invalid" means the server refused the grant, "error" means the server could not be reached.
 */
type TokenResult =
  | { type: "ok"; tokens: TokenResponse }
  | { type: "invalid" }
  | { type: "error" };

const now = (): number => Math.floor(Date.now() / 1000);

/**
 * Bytes in the base64url format without padding.
 */
const base64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

/**
 * Random string for the code verifier and the state.
 */
const randomString = (byteLength: number): string =>
  base64url(crypto.getRandomValues(new Uint8Array(byteLength)));

/**
 * Code challenge of the verifier: SHA-256 in base64url.
 */
const codeChallenge = async (verifier: string): Promise<string> =>
  base64url(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)),
    ),
  );

/**
 * Request to the token endpoint of the site.
 */
const requestToken = async (
  params: Record<string, string>,
): Promise<TokenResult> => {
  const { status, data } = await fetchServer(`${SITE_URL}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: CLIENT_ID, ...params }),
  });

  if (status === 200 && data?.access_token && data?.refresh_token)
    return { type: "ok", tokens: data };
  // 400/401: the grant is refused, other statuses (and 0, no answer) are errors of the server
  return status === 400 || status === 401
    ? { type: "invalid" }
    : { type: "error" };
};

/**
 * Authorization on the site in its window: returns the tokens of the extension.
 */
const authorize = async (
  permission?: TwitchPermission,
): Promise<TokenResponse | null> => {
  const redirectUri = chrome.identity.getRedirectURL();
  const verifier = randomString(48);
  const state = randomString(16);

  const authorizeUrl = new URL(`${SITE_URL}/oauth/authorize`);
  authorizeUrl.search = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: SCOPE,
    state,
    code_challenge: await codeChallenge(verifier),
    code_challenge_method: "S256",
    prompt: "login",
    ...(permission ? { twitch_permission: permission } : {}),
  }).toString();

  let resultUrl: string | undefined;
  try {
    resultUrl = await chrome.identity.launchWebAuthFlow({
      url: authorizeUrl.toString(),
      interactive: true,
    });
  } catch (e) {
    // The user closed the window
    if (import.meta.env.DEV) console.error(e);
    return null;
  }
  if (!resultUrl) return null;

  const result = new URL(resultUrl);
  const code = result.searchParams.get("code");
  if (result.searchParams.get("state") !== state || !code) return null;

  const token = await requestToken({
    grant_type: "authorization_code",
    redirect_uri: redirectUri,
    code_verifier: verifier,
    code,
  });
  return token.type === "ok" ? token.tokens : null;
};

/**
 * Logs the user in via Twitch on the site.
 * @param permission Twitch permission the user asks for.
 * @returns true if the user is logged in.
 */
export const login = async (
  permission?: TwitchPermission,
): Promise<boolean> => {
  if (!CLIENT_ID) {
    if (import.meta.env.DEV) console.error("VITE_OAUTH_CLIENT_ID is not set");
    return false;
  }

  const current = await account.get();
  const tokens = await authorize(permission);
  if (!tokens) return false;

  const { data: me } = await fetchServer(apiUrl("/user"), {
    accessToken: tokens.access_token,
  });
  if (!me?.success) return false;
  // The user is already logged in with another account: they should log out first
  if (current && current.id !== me.id) return false;

  const user: User = {
    id: me.id,
    roleId: me.role_id,
    username: me.username,
    picture: me.picture ?? undefined,
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresAt: now() + tokens.expires_in,
  };
  await settings.set({ user, grantedTwitchPermissions: me.twitch_permissions ?? null });

  return true;
};

// The refresh in progress: several requests at once wait for one refresh
let refreshing: Promise<User | undefined> | null = null;

/**
 * Refreshes the access token with the refresh token.
 * If the server refuses the refresh token, the user is logged out, if it cannot be reached, the user stays.
 */
const refresh = (user: User): Promise<User | undefined> => {
  refreshing ??= (async () => {
    try {
      const token = await requestToken({
        grant_type: "refresh_token",
        refresh_token: user.refreshToken!,
        scope: SCOPE,
      });

      if (token.type === "invalid") {
        await account.logout();
        return undefined;
      }
      if (token.type === "error") return user;

      const updated: User = {
        ...user,
        accessToken: token.tokens.access_token,
        refreshToken: token.tokens.refresh_token,
        expiresAt: now() + token.tokens.expires_in,
      };
      await settings.set({ user: updated });
      return updated;
    } finally {
      refreshing = null;
    }
  })();

  return refreshing;
};

/**
 * The user with a working access token: an expiring token is refreshed first.
 * @param force refresh even if the token has not expired (the server answered 401)
 */
export const getAuthorizedUser = async (
  force: boolean = false,
): Promise<User | undefined> => {
  const user = await account.get();
  if (!user) return undefined;

  if (!force && user.expiresAt && now() < user.expiresAt - REFRESH_MARGIN)
    return user;

  return refresh(user);
};

/**
 * Logs out the user of the old login (a long-lived token without a refresh token): they log in again with the new one.
 * The old login also kept the Twitch tokens in the storage; the logout removes them too.
 *
 * @deprecated Only for the update from the versions with the old login. Delete when they are no longer installed.
 * TODO(remove-legacy-extension-auth)
 */
export const logoutOldLogin = async (): Promise<void> => {
  const user = await settings.getAsync("user");
  if (user && !user.refreshToken) await account.logout();
};
