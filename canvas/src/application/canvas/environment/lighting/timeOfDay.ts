//* @type Config
//* @context Canvas
//* @utility Lighting presets for each time of day: sky gradient, sun and fill light.

import { Color } from "three";

export type TimeOfDay = "day" | "sunset" | "night";

export interface TimeOfDayPreset {
   label: string;
   /** Sky gradient, top of the screen first. */
   sky: [offset: number, color: string][];
   /** Draws stars over the upper sky. */
   stars?: boolean;
   hemisphere: { sky: string; ground: string; intensity: number };
   sun: { position: [number, number, number]; color: string; intensity: number };
}

export const TIME_OF_DAY_PRESETS: Record<TimeOfDay, TimeOfDayPreset> = {
   day: {
      label: "Día",
      sky: [
         [0, "#4a90d9"],
         [1, "#bfe3ff"],
      ],
      hemisphere: { sky: "#cfe8ff", ground: "#6f8f45", intensity: 1.1 },
      sun: { position: [-4, 12, 6], color: "#fff4d6", intensity: 3.2 },
   },
   sunset: {
      label: "Atardecer",
      sky: [
         [0, "#5a4a9c"],
         [0.5, "#e8727a"],
         [1, "#ffb56b"],
      ],
      hemisphere: { sky: "#c4a9f0", ground: "#6f8f45", intensity: 1 },
      sun: { position: [-8, 7, 9], color: "#ffb272", intensity: 3 },
   },
   night: {
      label: "Noche",
      sky: [
         [0, "#1a0f3d"],
         [0.6, "#3b2670"],
         [1, "#6b4a9e"],
      ],
      stars: true,
      hemisphere: { sky: "#a58ee0", ground: "#4a4a3a", intensity: 1.1 },
      sun: { position: [6, 9, -6], color: "#ffe9a8", intensity: 2 },
   },
};

/** Preset at each hour of the day; hours in between are interpolated. */
const KEYFRAMES: [hour: number, time: TimeOfDay][] = [
   [0, "night"],
   [5, "night"],
   [7, "sunset"],
   [11, "day"],
   [15, "day"],
   [18, "sunset"],
   [20, "night"],
   [24, "night"],
];

export interface ResolvedTimeOfDay {
   /** Sky colors at the top, middle and bottom of the screen. */
   sky: [string, string, string];
   /** 0 (no stars) to 1 (full night). */
   stars: number;
   hemisphere: TimeOfDayPreset["hemisphere"];
   sun: TimeOfDayPreset["sun"];
}

function sampleSky(stops: TimeOfDayPreset["sky"], at: number) {
   const color = new Color();
   for (let i = 1; i < stops.length; i++) {
      const [o0, c0] = stops[i - 1];
      const [o1, c1] = stops[i];
      if (at <= o1) return color.set(c0).lerp(new Color(c1), (at - o0) / (o1 - o0 || 1));
   }
   return color.set(stops[stops.length - 1][1]);
}

export function resolveTimeOfDay(hour: number): ResolvedTimeOfDay {
   const h = ((hour % 24) + 24) % 24;
   const index = Math.max(1, KEYFRAMES.findIndex(([end]) => h <= end));
   const [h0, t0] = KEYFRAMES[index - 1];
   const [h1, t1] = KEYFRAMES[index];
   const k = (h - h0) / (h1 - h0);
   const a = TIME_OF_DAY_PRESETS[t0];
   const b = TIME_OF_DAY_PRESETS[t1];
   const mix = (x: string, y: string) => `#${new Color(x).lerp(new Color(y), k).getHexString()}`;
   const sky = [0, 0.5, 1].map((at) => `#${sampleSky(a.sky, at).lerp(sampleSky(b.sky, at), k).getHexString()}`) as [string, string, string];
   const num = (x: number, y: number) => x + (y - x) * k;

   return {
      sky,
      stars: num(a.stars ? 1 : 0, b.stars ? 1 : 0),
      hemisphere: {
         sky: mix(a.hemisphere.sky, b.hemisphere.sky),
         ground: mix(a.hemisphere.ground, b.hemisphere.ground),
         intensity: num(a.hemisphere.intensity, b.hemisphere.intensity),
      },
      sun: {
         position: a.sun.position.map((v, i) => num(v, b.sun.position[i])) as [number, number, number],
         color: mix(a.sun.color, b.sun.color),
         intensity: num(a.sun.intensity, b.sun.intensity),
      },
   };
}
