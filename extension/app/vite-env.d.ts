/// <reference types="vite/client" />

// Variables of extension/.env, see .env.example; the build checks that they are set (vite.utils.ts)
interface ImportMetaEnv {
  readonly VITE_APP_API: string;
  readonly VITE_APP_SITE: string;
  readonly VITE_TELEGRAM: string;
  readonly VITE_GITHUB: string;
  readonly VITE_CHROME_WEB_STORE: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
