//* @type Hook
//* @context Canvas
//* @utility Eases weather settings toward the target mode so sky, light, fog and rain change gradually instead of snapping.

import { useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { type WeatherMode, type WeatherSettings, weatherSettings } from "./weatherMode";

/** Seconds a weather change takes to settle (roughly 95% of the way). */
const TRANSITION_SECONDS = 2.5;
const EPSILON = 0.001;
const KEYS = ["desaturate", "darken", "sun", "ambient", "sunlight", "fog", "rain", "hail"] as const;

export interface SmoothedWeather extends WeatherSettings {
   /** 0â€“1 rain strength while rain is starting or stopping. */
   rainAmount: number;
   /** 0–1 hail strength while hail is starting or stopping. */
   hailAmount: number;
}

function targetOf(mode: WeatherMode | undefined, fog: number | undefined) {
   const base = weatherSettings(mode);
   return { ...base, fog: base === weatherSettings("clear") ? 0 : fog ?? base.fog };
}

function toValues(settings: WeatherSettings) {
   return { desaturate: settings.desaturate, darken: settings.darken, sun: settings.sun, ambient: settings.ambient, sunlight: settings.sunlight, fog: settings.fog, rain: settings.rain ? 1 : 0, hail: settings.hail ? 1 : 0 };
}

export function useWeatherTransition(mode: WeatherMode | undefined, fog?: number): SmoothedWeather {
   const target = targetOf(mode, fog);
   const current = useRef(toValues(target));
   const [, refresh] = useState(0);
   const goal = toValues(target);

   useFrame((_, delta) => {
      const k = 1 - Math.exp(-Math.min(delta, 0.1) * (3 / TRANSITION_SECONDS));
      let changed = false;
      for (const key of KEYS) {
         const diff = goal[key] - current.current[key];
         if (diff === 0) continue;
         current.current[key] = Math.abs(diff) < EPSILON ? goal[key] : current.current[key] + diff * k;
         changed = true;
      }
      if (changed) refresh((n) => n + 1);
   });

   const v = current.current;
   return { ...target, desaturate: v.desaturate, darken: v.darken, sun: v.sun, ambient: v.ambient, sunlight: v.sunlight, fog: v.fog, rain: v.rain > 0, rainAmount: v.rain, hail: v.hail > 0, hailAmount: v.hail };
}
