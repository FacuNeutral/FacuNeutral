//* @type Config
//* @context Canvas
//* @utility Lighting presets for each time of day: sky gradient, sun and fill light.

import { Color } from "three";
import type { Scenario } from "../../data/scenarioSchema";
import { tintForWeather, type WeatherSettings } from "../weather/weatherMode";

export type TimeOfDay = "morning" | "day" | "sunset" | "night";
export const DEFAULT_CROP_GRASS_TINT_INFLUENCE = 0.1;
export const UNLIT_SKY_COLOR = "#7d8b96";

export function skyGradientColors(sky: readonly string[], weather: WeatherSettings) {
   return sky.map(color => tintForWeather(color, weather, weather.skyDesaturate));
}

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
   morning: {
      label: "Ma�ana",
      sky: [
         [0, "#a9b8ee"],
         [0.5, "#ffc2d1"],
         [1, "#ffdcb8"],
      ],
      hemisphere: { sky: "#ffd9e4", ground: "#86a55a", intensity: 1.5 },
      sun: { position: [8, 7, 9], color: "#ffc4ac", intensity: 3.6 },
   },
   day: {
      label: "D�a",
      sky: [
         [0, "#4a90d9"],
         [1, "#cfeaff"],
      ],
      hemisphere: { sky: "#e6f2ff", ground: "#6f8f45", intensity: 1.15 },
      sun: { position: [-4, 12, 6], color: "#ffffff", intensity: 3.4 },
   },
   sunset: {
      label: "Tarde",
      sky: [
         [0, "#9a80c4"],
         [0.5, "#ffa766"],
         [1, "#ffcf7a"],
      ],
      hemisphere: { sky: "#ffd9a8", ground: "#86a55a", intensity: 1.45 },
      sun: { position: [-8, 7, 9], color: "#ffac5c", intensity: 3.6 },
   },
   night: {
      label: "Noche",
      sky: [
         [0, "#2a2380"],
         [0.6, "#4c44a8"],
         [1, "#7d6cd0"],
      ],
      stars: true,
      hemisphere: { sky: "#b0a4ff", ground: "#5a5a78", intensity: 1.6 },
      sun: { position: [6, 9, -6], color: "#b9acff", intensity: 2.6 },
   },
};

/** Hour applied by each preset button; falls inside that preset's keyframe range. */
export const TIME_OF_DAY_HOURS: Record<TimeOfDay, number> = { morning: 7, day: 12, sunset: 17.5, night: 22 };

/** Neutral sun color used when a scenario has no lighting settings. */
export const NEUTRAL_SUN_TINT = "#fff3de";

/** Manual "Luz" panel values applied with a preset; unlisted presets use their sun color at 1×. */
const PRESET_LIGHTING_OVERRIDES: Partial<Record<TimeOfDay, { ambient: number; sun: number; color: string }>> = {
   day: { ambient: 1.05, sun: 1.25, color: NEUTRAL_SUN_TINT },
   night: { ambient: 1.3, sun: 1.75, color: "#7b3aff" },
};

export function presetLighting(time: TimeOfDay, shadows = true) {
   return { ambient: 1, sun: 1, color: TIME_OF_DAY_PRESETS[time].sun.color, ...PRESET_LIGHTING_OVERRIDES[time], shadows };
}

export type LightingSettings = NonNullable<Scenario["lighting"]>;
export type LightingProfiles = NonNullable<LightingSettings["profiles"]>;
export const DAY_PROFILE_IDS: TimeOfDay[] = ["morning", "day", "sunset", "night"];

/** Keep legacy manual settings at noon while supplying independent defaults for the other anchors. */
export function lightingProfiles(settings?: LightingSettings): LightingProfiles {
   if (settings?.profiles) return Object.fromEntries(DAY_PROFILE_IDS.map(id =>
      [id, { ...settings.profiles![id], grassHue: settings.profiles![id].grassHue ?? (id === "night" ? 150 : 0) }],
   )) as LightingProfiles;
   const profile = (time: TimeOfDay): LightingProfiles[TimeOfDay] => {
      const values = time === "day" && settings ? settings : presetLighting(time);
      return { ambient: values.ambient, sun: values.sun, color: values.color,
         hour: TIME_OF_DAY_HOURS[time], lanternIntensity: settings?.lanternIntensity ?? 1,
         grassHue: time === "night" ? 150 : 0 };
   };
   return { morning: profile("morning"), day: profile("day"), sunset: profile("sunset"), night: profile("night") };
}

/** Linear interpolation between adjacent authored anchors, including the interval across midnight. */
export function resolveLighting(hour: number, settings?: LightingSettings) {
   const profiles = Object.values(lightingProfiles(settings)).sort((a, b) => a.hour - b.hour);
   const h = ((hour % 24) + 24) % 24;
   const next = profiles.findIndex(profile => profile.hour > h);
   const a = profiles[(next === -1 ? profiles.length : next) - 1] ?? profiles[profiles.length - 1];
   const b = profiles[next === -1 ? 0 : next];
   const span = (b.hour - a.hour + 24) % 24;
   const k = ((h - a.hour + 24) % 24) / span;
   const mix = (x: number, y: number) => x + (y - x) * k;
   return {
      ambient: mix(a.ambient, b.ambient), sun: mix(a.sun, b.sun),
      lanternIntensity: mix(a.lanternIntensity, b.lanternIntensity),
      grassHue: mix(a.grassHue ?? 0, b.grassHue ?? 0),
      grassHueIntensity: mix(a.grassHueIntensity ?? 1, b.grassHueIntensity ?? 1),
      cropGrassTintInfluence: mix(a.cropGrassTintInfluence ?? DEFAULT_CROP_GRASS_TINT_INFLUENCE, b.cropGrassTintInfluence ?? DEFAULT_CROP_GRASS_TINT_INFLUENCE),
      color: `#${new Color(a.color).lerp(new Color(b.color), k).getHexString()}`,
      shadows: settings?.shadows ?? true,
   };
}

/** Preset at each hour of the day; hours in between are interpolated. */
const KEYFRAMES: [hour: number, time: TimeOfDay][] = [
   [0, "night"],
   [4.5, "night"],
   [6, "morning"],
   [7.5, "morning"],
   [10, "day"],
   [15, "day"],
   [17, "sunset"],
   [18.5, "sunset"],
   [20.5, "night"],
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
