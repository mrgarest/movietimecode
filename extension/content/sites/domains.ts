/**
 * Domains of the supported sites.
 * No imports here: the build (manifest.config.ts) reads this file in Node.
 */
export const SITE_DOMAINS = {
  uakino: "uakino.best",
  uaserials: "uaserials.com",
} as const;

export type SiteID = keyof typeof SITE_DOMAINS;
