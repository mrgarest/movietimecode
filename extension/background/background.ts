import { account } from "@/utils/account";
import { getAuthorizedUser, login, logoutOldLogin } from "./auth";
import { eventApi } from "@/api/event";
import { fetchServer } from "@/api/server";
import { EventType } from "@/enums/event";
import { migrateRemovedActions, migrateSettings, settings } from "@/utils/settings";
import { handleOBSMessage } from "./obs";

/**
 * Ensures a device token is generated when the extension is installed.
 */
chrome.runtime.onInstalled.addListener(async (details) => {
  await settings.waitReady();
  await migrateSettings();
  // TODO(remove-obs-scene-migration): delete after 5.0.0 is widely installed, see migrateRemovedActions
  await migrateRemovedActions();
  const deviceToken = await account.deviceToken();
  await logoutOldLogin();
  const installedAt = settings.get("installedAt");
  if (!installedAt) {
    await settings.set({ installedAt: Date.now() });
    if (!import.meta.env.DEV) {
      await eventApi.sendFromBackground({
        device_token: deviceToken,
        type: EventType.INSTALLED,
        platform: "extension",
      });
    }
  }
});

/**
 * Opens the extension page when the browser action icon is clicked.
 */
chrome.action.onClicked.addListener(() => goToTab({ to: "/settings" }));

/**
 * Handles commands and passes them to the content script of the active tab.
 */
chrome.commands.onCommand.addListener(async (command) => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
  chrome.tabs.sendMessage(tab.id, { type: "command", command });
});

/**
 * Handles messages received via `chrome.runtime.onMessage`.
 */
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Only the extension's own pages and content scripts
  if (sender.id !== chrome.runtime.id) return false;

  switch (message.type) {
    case "fetchData":
      return fetchData(message, sendResponse);
    case "login":
      login(message.permission)
        .then(sendResponse)
        .catch(() => sendResponse(false));
      return true;
    case "goToTab":
      goToTab(message, sender.tab);
      break;
    default:
      break;
  }

  if (!message.type?.startsWith("obs:") || !sender.tab?.id) return false;

  handleOBSMessage(message, sender.tab.id)
    .then(sendResponse)
    .catch((error) =>
      sendResponse({ type: "obs:error", error: String(error) }),
    );

  return true;
});

/**
 * Checks that the URL leads to the site of the server (the same origin as VITE_APP_SITE).
 * @param url
 */
const isServerUrl = (url: unknown): boolean => {
  if (typeof url !== "string") return false;
  try {
    return new URL(url).origin === new URL(import.meta.env.VITE_APP_SITE).origin;
  } catch {
    return false;
  }
};

/**
 * Checks that the URL is a method of the API (VITE_APP_API): only these requests get the user's token.
 * @param url
 */
const isApiUrl = (url: unknown): boolean => {
  if (typeof url !== "string") return false;
  try {
    const target = new URL(url);
    const api = new URL(import.meta.env.VITE_APP_API.replace(/\/*$/, "/"));
    return target.origin === api.origin && target.pathname.startsWith(api.pathname);
  } catch {
    return false;
  }
};

/**
 * Opens a new tab with the extension and navigates to the specified section (hash).
 * @param message
 */
const goToTab = (message: any, from?: chrome.tabs.Tab) => {
  let url: string;
  if (message.url) {
    if (!isServerUrl(message.url)) return;
    url = message.url;
  } else if (message.to) {
    url = chrome.runtime.getURL("index.html") + "#" + message.to;
  } else return;

  // In the window of the tab the action came from: the window of the login may have been the last focused one
  chrome.tabs
    .create({ url, ...(from?.windowId !== undefined ? { windowId: from.windowId } : {}) })
    .catch(() => chrome.tabs.create({ url }));
};

/**
 * Performs an HTTP request via fetch and returns the result to the background script.
 * @param message Object with URL and request parameters.
 * @param sendResponse Function to send the response.
 * @returns true if the request was performed.
 */
const fetchData = (
  message: any,
  sendResponse: (response?: any) => void,
): boolean => {
  if (!message.url) {
    sendResponse({ error: "URL is required" });
    return false;
  }
  // The user's token goes only to our server
  if (!isApiUrl(message.url)) {
    sendResponse({ error: "URL is not allowed" });
    return false;
  }
  (async () => {
    const options = message.options ?? {};

    /**
     * Performs the request with the token of the user.
     * @param force refresh the token before the request
     */
    const send = async (force: boolean = false) => {
      const user = await getAuthorizedUser(force);
      return {
        user,
        result: await fetchServer(message.url, {
          method: options.method,
          headers: options.headers,
          body: options.body,
          accessToken: user?.accessToken,
        }),
      };
    };

    let { user, result } = await send();
    // The token was revoked or expired earlier than expected: one more try with a refreshed token
    if (result.status === 401 && user?.refreshToken) {
      ({ result } = await send(true));
    }

    // No answer or not JSON: request() turns it into the CLIENT_RESPONSE_NOT_RECEIVED answer
    sendResponse(result.data);
  })();

  return true;
};
