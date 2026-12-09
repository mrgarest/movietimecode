import { SiteDriver } from "@/types/sites";
import { SITE_DOMAINS, SiteID } from "./domains";
import { uakinoDriver } from "./uakino";
import { uaserialsDriver } from "./uaserials";

// Every site of SITE_DOMAINS must have a driver
const drivers: Record<SiteID, SiteDriver> = {
  uakino: uakinoDriver,
  uaserials: uaserialsDriver,
};

/**
 * Driver of the site, for its domain and subdomains (e.g. www.).
 */
export const getSiteDriver = (hostname: string): SiteDriver | undefined => {
  const site = Object.entries(SITE_DOMAINS).find(([, domain]) =>
    hostname === domain || hostname.endsWith(`.${domain}`),
  );
  return site && drivers[site[0] as SiteID];
};
