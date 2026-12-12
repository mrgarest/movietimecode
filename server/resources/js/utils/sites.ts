/**
 * Sites where the extension works.
 */
export const SUPPORTED_SITES = ["uakino.best", "uaserials.com"] as const;

/**
 * Supported sites as one string for texts: "uakino.best, uaserials.com".
 */
export const supportedSitesText = (): string => SUPPORTED_SITES.join(", ");
