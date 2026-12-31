/**
 * Sites where the extension works.
 */
export const SUPPORTED_SITES = [
    "uakino.best",
    "uakino.top",
    "uaserials.com",
    "uaserials.my",
    "uafix.net",
] as const;

/**
 * Supported sites as one string for texts.
 */
export const supportedSitesText = (): string => SUPPORTED_SITES.join(", ");
