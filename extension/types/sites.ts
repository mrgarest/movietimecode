export interface SiteMovie {
  title?: string;
  originalTitle?: string;
  year?: number;
}

export interface SiteDriver {
  getPlayer(): Promise<HTMLIFrameElement | undefined>;
  getContainerForControlBar(): HTMLElement | undefined;
  getMovie(): SiteMovie;
}
