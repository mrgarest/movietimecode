import type { PlayerDriver } from "@/types/player";

export interface SiteMovie {
  title?: string;
  originalTitle?: string;
  year?: number;
}

export interface SiteDriver {
  getPlayer(): Promise<PlayerDriver | undefined>;
  mountControlBar(root: HTMLElement): boolean;
  getMovie(): SiteMovie;
}
