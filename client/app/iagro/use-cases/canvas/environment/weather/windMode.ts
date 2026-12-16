//* @type Config
//* @context Canvas
//* @utility Global windy-weather mode: one tuning table that overrides plant sway and air particles together. "off" leaves the scene untouched.

import { createContext, useContext } from "react";

export const WIND_MODES = ["off", "windy", "gale"] as const;
export type WindMode = typeof WIND_MODES[number];

export interface WindModeSettings {
   label: string;
   /** Plant sway amplitude multiplier (same 1–4 scale as the per-object "Viento" animation). */
   vegetation: number;
   /** Particle wind slider value in [0, 1]; also drives gusts and the sunlight drift. */
   particles: number;
   /** Multiplier for the configured particle amount (capped at 100%). */
   amount: number;
}

/** Tune these two presets to adjust the windy weather everywhere at once. */
export const WIND_MODE_SETTINGS: Record<Exclude<WindMode, "off">, WindModeSettings> = {
   windy: { label: "Ventoso", vegetation: 2, particles: 0.7, amount: 1 },
   gale: { label: "Muy ventoso", vegetation: 4, particles: 1, amount: 1.45 },
};

/** Terrain flowers, wheat and tomatoes are planted densely, so they sway a fraction of what isolated plants do. */
export const TERRAIN_PLANT_WIND_SCALE = 0.55;

export function windModeSettings(mode?: WindMode): WindModeSettings | null {
   return mode && mode !== "off" ? WIND_MODE_SETTINGS[mode] : null;
}

/** Active windy-weather settings for the scene, or null when the mode is off. */
export const WindModeContext = createContext<WindModeSettings | null>(null);
export const useWindMode = () => useContext(WindModeContext);
