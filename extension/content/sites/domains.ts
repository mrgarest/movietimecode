/**
 * Domains of the supported sites.
 * No imports here: the build (manifest.config.ts) reads this file in Node.
 */
export const SITE_DOMAINS = {
  uakino: "uakino.best",
  uakinoTop: "uakino.top",
  uaserials: "uaserials.com",
  uaserialsMy: "uaserials.my",
  uafix: "uafix.net",
} as const;

/**
 * Addresses of the PlayerJS iframes that need playerjs-bridge.ts, as match patterns.
 */
export const PLAYERJS_BRIDGE_PATTERNS = [
  "*://*.zetvideo.net/*",
  "*://*.hdvbua.pro/embed/*",
] as const;

export type SiteID = keyof typeof SITE_DOMAINS;
