import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import screenshotsPlugin from "./vite-plugin-screenshots";
import designTokensPlugin from "./vite-plugin-design-tokens";
import scenariosPlugin from "./vite-plugin-scenarios";
import canvasTestPlugin from "./vite-plugin-canvas-test";
import canvasDebugPlugin from "./vite-plugin-canvas-debug";
import scenarioControlsPlugin from "./vite-plugin-scenario-controls";
import stagesPlugin from "./vite-plugin-stages";
import portraitAnimationsPlugin from "./vite-plugin-portrait-animations";
import canvasCachePlugin from "./vite-plugin-canvas-cache";
import canvasAppearancePlugin from "./vite-plugin-canvas-appearance";

// https://vitejs.dev/config/
export default defineConfig(() => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [react(), canvasCachePlugin(), screenshotsPlugin(), designTokensPlugin(), scenariosPlugin(), scenarioControlsPlugin(), stagesPlugin(), portraitAnimationsPlugin(), canvasTestPlugin(), canvasDebugPlugin(), canvasAppearancePlugin()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime", "@tanstack/react-query", "@tanstack/query-core"],
  },
}));
