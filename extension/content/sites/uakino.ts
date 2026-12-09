import { SiteDriver, SiteMovie } from "@/types/sites";
import { waitForElement } from "@/utils/page";
import { findYear, getText, YEAR_LINK } from "./helpers";

/**
 * The iframe of the player.
 */
const getPlayer = async (): Promise<HTMLIFrameElement | undefined> => {
  // Movie pages have one player, TV series a playlist that loads it later
  if (!document.querySelector(".movie-right .players-section .playlists-ajax")) {
    return document.querySelector<HTMLIFrameElement>(
      ".movie-right .players-section iframe[id^='pre']:not(#pre-trailer)",
    ) ?? undefined;
  }
  return waitForElement<HTMLIFrameElement>(
    ".movie-right .players-section .playlists-ajax iframe#playerfr",
  ).catch(() => undefined);
};

/**
 * The element under the player after which the control bar is mounted.
 */
const getContainerForControlBar = (): HTMLElement | undefined =>
  document.querySelector<HTMLElement>(
    ".movie-right .players-section .playlists-ajax .playlists-player > .playlists-videos",
  ) ?? document.querySelector<HTMLElement>(
    ".movie-right .players-section .box.full-text.visible",
  ) ?? undefined;

/**
 * Movie from the page.
 */
const getMovie = (): SiteMovie => ({
  title: getText(".alltitle .solototle, h1 .solototle"),
  originalTitle: getText(".alltitle .origintitle i, h1 + .origintitle i"),
  year: findYear(YEAR_LINK),
});

export const uakinoDriver: SiteDriver = { getPlayer, getContainerForControlBar, getMovie };
