//* @type Config
//* @context Canvas
//* @utility Default atmosphere settings (shaders and wind particles) for scenarios that have not configured them.

import type { AtmosphereSettings } from "../data/scenarioSchema";

export const DEFAULT_ATMOSPHERE: AtmosphereSettings = {
   effects: { enabled: true, intensity: 0.6, grain: 0.18, smoothing: 0.75 },
   groundDust: 0.18,
   particles: { enabled: true, amount: 0.45, wind: 0.35 },
};

export function resolveAtmosphere(atmosphere?: AtmosphereSettings): AtmosphereSettings {
   return {
      ...DEFAULT_ATMOSPHERE,
      ...atmosphere,
      effects: { ...DEFAULT_ATMOSPHERE.effects, ...atmosphere?.effects },
   };
}
