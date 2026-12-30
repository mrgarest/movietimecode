import type { Manifest } from "webextension-polyfill-ts";
import pkg from "./package.json";
import { PLAYERJS_BRIDGE_PATTERNS, SITE_DOMAINS } from "./content/sites/domains";

// Sites with players where the content script works, with their subdomains
const sitePatterns = Object.values(SITE_DOMAINS).map(
  (domain) => `*://*.${domain}/*`,
);

// Domain of the address with its subdomains, for match patterns: *://*.example.com
const hostOf = (url: string) => `*://*.${new URL(url).hostname}`;

const icon = (size: number) => `/icons/${size}.png`;

/**
 * Manifest of the extension.
 */
export default function getManifest(
  env: Record<string, string>,
  isDev: boolean,
) {
  const siteHost = hostOf(env.VITE_APP_SITE);
  const serverPatterns = [...new Set([siteHost, hostOf(env.VITE_APP_API)])].map(
    (host) => `${host}/*`,
  );
  return {
    name: "__MSG_appName__",
    description: "__MSG_appDesc__",
    author: "Garest",
    version: pkg.version,
    manifest_version: 3,
    minimum_chrome_version: "116",
    default_locale: "uk",
    homepage_url: env.VITE_APP_SITE,
    commands: {
      "censoring-player-content": {
        suggested_key: {
          default: "Alt+X",
        },
        description: "__MSG_censoringPlayerContent__",
      },
    },
    action: {
      default_icon: icon(128),
      default_title: "__MSG_appName__",
    },
    icons: {
      16: icon(16),
      48: icon(48),
      128: icon(128),
    },
    host_permissions: [...serverPatterns, ...sitePatterns],
    content_scripts: [
      {
        matches: sitePatterns,
        js: ["assets/caesura.js"],
        css: ["assets/content.css"],
        run_at: "document_start",
      },
      {
        matches: [...PLAYERJS_BRIDGE_PATTERNS],
        js: ["assets/playerjs-bridge.js"],
        run_at: "document_start",
        all_frames: true,
        world: "MAIN",
      },
      {
        matches: [`${siteHost}/*`, ...(isDev ? ["*://localhost/*"] : [])],
        js: ["assets/post-command.js"],
        run_at: "document_start",
      },
    ],
    web_accessible_resources: [
      {
        resources: ["images/*", "icons/*", "sounds/*", "assets/content.css"],
        matches: ["<all_urls>"],
      },
    ],
    background: {
      service_worker: "assets/background.js",
      type: "module",
    },
    permissions: ["storage", "identity"],
  } as Manifest.WebExtensionManifest;
}
