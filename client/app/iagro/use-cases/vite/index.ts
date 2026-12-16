import type { Plugin } from "vite";
import canvasCachePlugin from "./canvas-cache";
import scenariosPlugin from "./scenarios";
import scenarioControlsPlugin from "./scenario-controls";
import stagesPlugin from "./stages";
import portraitAnimationsPlugin from "./portrait-animations";
import canvasTestPlugin from "./canvas-test";
import canvasDebugPlugin from "./canvas-debug";
import canvasAppearancePlugin from "./canvas-appearance";

export function iagroPlugins(): Plugin[] {
  return [
    canvasCachePlugin(),
    scenariosPlugin(),
    scenarioControlsPlugin(),
    stagesPlugin(),
    portraitAnimationsPlugin(),
    canvasTestPlugin(),
    canvasDebugPlugin(),
    canvasAppearancePlugin(),
  ];
}
