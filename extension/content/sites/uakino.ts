import { SiteDriver, SiteMovie } from "@/types/sites";
import type { PlayerDriver } from "@/types/player";
import { createPlayerjsPlayer } from "../players/playerjs";
import { waitForElement } from "@/utils/page";
import { findYear, getText, YEAR_LINK } from "./helpers";

/**
 * The iframe of the player.
 */
const findPlayer = async (): Promise<HTMLIFrameElement | undefined> => {
  // Movie pages have one player, TV series a playlist that loads it later
  if (!document.querySelector(".movie-right .players-section .playlists-ajax")) {
    return document.querySelector<HTMLIFrameElement>(
      ".movie-right .players-section iframe[id^='pre']:not(#pre-trailer)",
    ) ?? undefined;
  }
  return waitForElement<HTMLIFrameElement>(
    ".movie-right .players-section .playlists-ajax iframe#playerfr",
    { timeout: Infinity, interval: 300 },
  ).catch(() => undefined);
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
const mountControlBar = (root: HTMLElement): boolean => {
  const container = document.querySelector<HTMLElement>(
    ".movie-right .players-section .playlists-ajax .playlists-player > .playlists-videos",
  ) ?? document.querySelector<HTMLElement>(
    ".movie-right .players-section .box.full-text.visible",
  );
  container?.after(root);
  return !!container;
};

/**
 * Movie from the page.
 */
const getMovie = (): SiteMovie => ({
  title: getText(".alltitle .solototle, h1 .solototle"),
  originalTitle: getText(".alltitle .origintitle i, h1 + .origintitle i"),
  year: findYear(YEAR_LINK),
});

export const uakinoDriver: SiteDriver = { getPlayer, mountControlBar, getMovie };
