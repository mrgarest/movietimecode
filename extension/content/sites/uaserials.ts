import { SiteDriver, SiteMovie } from "@/types/sites";
import { waitForElement, waitForShadowRoot } from "@/utils/page";
import { findYear, getText, YEAR_LINK } from "./helpers";

const STYLES_ID = "mt-content-styles";

/**
 * Adds the styles of the extension to the shadow root, since the page styles do not reach it.
 */
const injectStyles = (shadowRoot: ShadowRoot) => {
  if (shadowRoot.getElementById(STYLES_ID)) return;
  const link = document.createElement("link");
  link.id = STYLES_ID;
  link.rel = "stylesheet";
  link.href = chrome.runtime.getURL("assets/content.css");
  shadowRoot.appendChild(link);
};

/**
 * The iframe of the player.
 */
const getPlayer = async (): Promise<HTMLIFrameElement | undefined> => {
  try {
    // The player is in the shadow root of this element
    const shadowRoot = await waitForShadowRoot("player-control");
    injectStyles(shadowRoot);
    return await waitForElement<HTMLIFrameElement>("iframe", { root: shadowRoot });
  } catch {
    return undefined;
  }
};

/**
 * The element under the player after which the control bar is mounted.
 */
const getContainerForControlBar = (): HTMLElement | undefined =>
  document.querySelector<HTMLElement>(".fplayer.tabs-box.sect") ?? undefined;

/**
 * Movie from the page.
 */
const getMovie = (): SiteMovie => ({
  title: getText(".short-header .short-title .oname_ua"),
  originalTitle: getText(".short-header .oname"),
  year: findYear(YEAR_LINK, /\/year\/(\d+)\//i),
});

export const uaserialsDriver: SiteDriver = { getPlayer, getContainerForControlBar, getMovie };
