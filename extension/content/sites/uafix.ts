import { SiteDriver, SiteMovie } from "@/types/sites";
import type { PlayerDriver } from "@/types/player";
import { createPlayerjsPlayer } from "../players/playerjs";
import { getText } from "./helpers";

/**
 * Driver of the PlayerJS players in the iframes, controlled through playerjs-bridge.ts.
 * A movie can have several players in tabs (e.g. the second one with subtitles).
 */
const getPlayer = async (): Promise<PlayerDriver | undefined> => {
  const players = [
    ...document.querySelectorAll<HTMLIFrameElement>(".fplayer .video-box iframe[src*='zetvideo.net/']"),
  ].map((iframe) => ({ iframe, driver: createPlayerjsPlayer(iframe) }));
  if (players.length === 0) return undefined;

  const first = players[0].driver;
  // Player of the open tab
  const current = () => players.find(({ iframe }) => iframe.offsetWidth > 0)?.driver ?? first;

  return {
    play: () => current().play(),
    pause: () => current().pause(),
    mute: () => current().mute(),
    unmute: () => current().unmute(),
    seek: (seconds) => current().seek(seconds),
    setFullscreen: (enabled) => current().setFullscreen(enabled),
    // All the players, so that a change of the tab does not reveal the hidden content
    setVisible: (visible) => players.forEach(({ driver }) => driver.setVisible(visible)),
    isVisible: () => first.isVisible(),
    setBlur: (enabled, blurPower) => players.forEach(({ driver }) => driver.setBlur(enabled, blurPower)),
    isBlurred: () => first.isBlurred(),
    // The page gets the events of all its players
    onTime: first.onTime,
    onPlay: first.onPlay,
    onPause: first.onPause,
  };
};

/**
 * Puts the control bar under the player.
 */
const mountControlBar = (root: HTMLElement): boolean => {
  const container = [...document.querySelectorAll<HTMLElement>(".fplayer .video-box")].at(-1);
  container?.after(root);
  return !!container;
};

/**
 * Title of the series from the page, if the page is an episode. The title of the series is in the link after the title of the episode.
 */
const getSeriesOriginalTitle = (title?: string): string | undefined => {
  const prefix = `${title} / `;
  return [...document.querySelectorAll(".speedbar a")]
    .map((link) => link.textContent?.trim() ?? "")
    .find((text) => text.startsWith(prefix))
    ?.slice(prefix.length);
};

/**
 * Movie from the page. The page of an episode does not have the year of the series.
 */
const getMovie = (): SiteMovie => {
  const title = getText("#ftitle [itemprop='name']")
    ?? getText("#ftitle")?.replace(/\s+дивитись онлайн.*$/i, "");
  const originalTitle = getText("#ftitle + .eng-rus") ?? getSeriesOriginalTitle(title);
  return {
    title,
    originalTitle: originalTitle?.split(" / ")[0],
    year: Number(getText("#finfo .year")) || undefined,
  };
};

export const uafixDriver: SiteDriver = { getPlayer, mountControlBar, getMovie };
