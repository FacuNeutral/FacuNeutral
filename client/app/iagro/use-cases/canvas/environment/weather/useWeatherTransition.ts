//* @type Hook
//* @context Canvas
//* @utility Eases weather settings toward the target mode so sky, light, fog and rain change gradually instead of snapping.

import { useState } from "react";
import { useFrame } from "@react-three/fiber";
import { type WeatherMode, type WeatherSettings, weatherSettings } from "./weatherMode";

/** Seconds a weather change takes to settle (roughly 95% of the way). */
const TRANSITION_SECONDS = 2.5;
const EPSILON = 0.001;
const KEYS = ["desaturate", "skyDesaturate", "darken", "sun", "ambient", "sunlight", "fog", "rain", "hail"] as const;

/** Frame-owned values: read inside useFrame; the object identity stays stable across mode changes. */
export interface SmoothedWeather extends WeatherSettings {
   /** 0–1 rain strength while rain is starting or stopping. */
   rainAmount: number;
   /** 0-1 hail strength while hail is starting or stopping. */
   hailAmount: number;
}

function targetOf(mode: WeatherMode | undefined, fog: number | undefined) {
   const base = weatherSettings(mode);
   return { ...base, fog: base === weatherSettings("clear") ? 0 : fog ?? base.fog };
}

function toValues(settings: WeatherSettings) {
   return { desaturate: settings.desaturate, skyDesaturate: settings.skyDesaturate ?? settings.desaturate, darken: settings.darken, sun: settings.sun, ambient: settings.ambient, sunlight: settings.sunlight, fog: settings.fog, rain: settings.rain ? 1 : 0, hail: settings.hail ? 1 : 0 };
}

export function useWeatherTransition(mode: WeatherMode | undefined, fog?: number): SmoothedWeather {
   const target = targetOf(mode, fog);
   // One live object shared by frame subscribers, never React state per frame.
   const [current] = useState(() => toValues(target));
   const [weather] = useState<SmoothedWeather>(() => ({ ...target, skyDesaturate: current.skyDesaturate, rainAmount: current.rain, hailAmount: current.hail }));
   const goal = toValues(target);

   useFrame((_, delta) => {
      const k = 1 - Math.exp(-Math.min(delta, 0.1) * (3 / TRANSITION_SECONDS));
      for (const key of KEYS) {
         const diff = goal[key] - current[key];
         if (diff === 0) continue;
         // eslint-disable-next-line react-hooks/immutability -- Frame-owned simulation values; no React state setter is used.
         current[key] = Math.abs(diff) < EPSILON ? goal[key] : current[key] + diff * k;
      }
      Object.assign(weather, target, current, { rain: current.rain > 0, rainAmount: current.rain, hail: current.hail > 0, hailAmount: current.hail });
   }, -2);

   return weather;
}
