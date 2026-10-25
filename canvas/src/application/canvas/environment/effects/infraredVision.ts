import { createContext } from "react";
import type { AtmosphereSettings } from "../../data/scenarioSchema";

export const DEFAULT_INFRARED = {
   mode: "off" as "off" | "scanning" | "result",
   scanSpeed: 1,
   scanDuration: 4,
   sepiaColor: "#9786a7",
   bodyColor: "#cf0048",
   bandColor: "#ff4068",
   glowColor: "#ff174f",
   markerColor: "#f3e7ff",
   laserColor: "#ff3877",
};
export type InfraredSettings = typeof DEFAULT_INFRARED;

/** The last entity finishes its acquisition blink exactly at the configured duration. */
export function infraredAcquisition(elapsed: number, rank: number, count: number, duration: number) {
   if (elapsed >= duration) return true;
   const blinkDuration = Math.min(0.6, duration);
   const start = count > 1 ? rank / (count - 1) * (duration - blinkDuration) : 0;
   const progress = (elapsed - start) / blinkDuration;
   if (progress <= 0) return false;
   if (progress >= 1) return true;
   // Three increasingly long flashes resolve into a permanently detected body.
   const pulse = progress * 3;
   return pulse % 1 < 0.25 + progress * 0.65;
}

export function resolveInfrared(atmosphere?: AtmosphereSettings): InfraredSettings {
   return {
      ...DEFAULT_INFRARED,
      mode: atmosphere?.infraredVision ? "scanning" : "off",
      ...atmosphere?.infrared,
   };
}

/** Scene-scoped override; authored camera settings are never changed by the vision mode. */
export const InfraredVisionContext = createContext<boolean | null>(null);
export const InfraredResultContext = createContext(false);
