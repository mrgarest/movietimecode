import path from "path";
import { AliasOptions, PluginOption, UserConfig } from "vite";
import pkg from "./package.json";

export const banner = (): string => `/**
 * Movie Timecode Browser Extension
 * Release date: ${new Date().toISOString().split("T")[0]}
 * @version ${pkg.version}
 * @author Garest
 * @link https://movietimecode.garest.net
 * @license MIT
 */`;

export const alias: AliasOptions = {
  "@": path.resolve(__dirname, "."),
};

/**
 * Development build (`--mode development`, npm run dev): source maps and debug logs.
 * A release build never has them.
 */
export const isDevelopment = (mode: string) => mode === "development";

interface BuildDefineConfig {
  mode: string;
  plugins?: PluginOption[];
  /** Entry file of the script, relative to the project root. */
  input: string;
  /** Output name of the script: assets/[name].js */
  name: string;
  /**
   * iife — content scripts (they can't be ES modules),
   * es — module service worker (background, "type": "module" in the manifest).
   */
  format: "iife" | "es";
  /** Output path of the CSS imported by the script, e.g. "assets/content.css". */
  cssFileName?: string;
}

/**
 * Build config for a single extension script.
 * Each script is built separately into one self-contained file without chunks,
 * because content scripts and the service worker can't load extra chunks.
 */
export const buildDefineConfig = (options: BuildDefineConfig): UserConfig => {
  return {
    mode: options.mode,
    plugins: options.plugins,
    resolve: {
      alias: alias,
    },
    build: {
      emptyOutDir: false,
      rollupOptions: {
        input: { [options.name]: path.resolve(__dirname, options.input) },
        output: {
          format: options.format,
          inlineDynamicImports: true,
          entryFileNames: "assets/[name].js",
          assetFileNames: (asset) =>
            options.cssFileName && asset.names.some((name) => name.endsWith(".css"))
              ? options.cssFileName
              : "assets/[name].[ext]",
          banner: banner(),
        },
      },
      cssCodeSplit: !options.cssFileName,
      sourcemap: isDevelopment(options.mode),
    },
  };
};
