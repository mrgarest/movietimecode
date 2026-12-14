/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APP_API: string;
  readonly VITE_APP_SITE: string;
  readonly VITE_OAUTH_CLIENT_ID: string;
  readonly VITE_TELEGRAM: string;
  readonly VITE_GITHUB: string;
  readonly VITE_CHROME_WEB_STORE: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
