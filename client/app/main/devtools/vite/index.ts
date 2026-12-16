import type { Plugin } from "vite";
import screenshotsPlugin from "./screenshots";
import designTokensPlugin from "./design-tokens";

export function devtoolsPlugins(): Plugin[] {
  return [
    screenshotsPlugin(),
    designTokensPlugin(),
  ];
}
