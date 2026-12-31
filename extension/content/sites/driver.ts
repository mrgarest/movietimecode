import { SiteDriver } from "@/types/sites";
import { SITE_DOMAINS, SiteID } from "./domains";
import { uafixDriver } from "./uafix";
import { uakinoDriver } from "./uakino";
import { uaserialsDriver } from "./uaserials";
import { uaserialsMyDriver } from "./uaserials-my";

// Every site of SITE_DOMAINS must have a driver
const drivers: Record<SiteID, SiteDriver> = {
  uakino: uakinoDriver,
  uakinoTop: uakinoDriver,
  uaserials: uaserialsDriver,
  uaserialsMy: uaserialsMyDriver,
  uafix: uafixDriver,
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
