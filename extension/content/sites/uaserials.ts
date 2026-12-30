import { SiteDriver, SiteMovie } from "@/types/sites";
import type { PlayerDriver } from "@/types/player";
import { createPlayerjsPlayer } from "../players/playerjs";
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
const findPlayer = async (): Promise<HTMLIFrameElement | undefined> => {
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
 * Driver of the PlayerJS player in the iframe.
 */
const getPlayer = async (): Promise<PlayerDriver | undefined> => {
  const iframe = await findPlayer();
  return iframe && createPlayerjsPlayer(iframe);
};

/**
 * Puts the control bar under the player.
 */
export const mountControlBar = (root: HTMLElement): boolean => {
  const container = document.querySelector<HTMLElement>(".fplayer.tabs-box.sect");
  container?.after(root);
  return !!container;
};

/**
 * Movie from the page.
 */
export const getMovie = (): SiteMovie => ({
  title: getText(".short-header .short-title .oname_ua"),
  originalTitle: getText(".short-header .oname"),
  year: findYear(YEAR_LINK, /\/year\/(\d+)\//i),
});

export const uaserialsDriver: SiteDriver = { getPlayer, mountControlBar, getMovie };
