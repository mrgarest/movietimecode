import { SiteDriver } from "@/types/sites";
import type { PlayerDriver } from "@/types/player";
import { createPlayerjsPlayer } from "../players/playerjs";
import { getMovie, mountControlBar } from "./uaserials";

/**
 * Driver of the PlayerJS player in the iframe, controlled through playerjs-bridge.ts.
 */
const getPlayer = async (): Promise<PlayerDriver | undefined> => {
  const iframe = document.querySelector<HTMLIFrameElement>(".fplayer .video_box iframe");
  return iframe ? createPlayerjsPlayer(iframe) : undefined;
};

// The pages have the same markup as uaserials.com, only the player is different
export const uaserialsMyDriver: SiteDriver = { getPlayer, mountControlBar, getMovie };
