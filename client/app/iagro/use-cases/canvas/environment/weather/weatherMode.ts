//* @type Config
//* @context Canvas
//* @utility Sky weather modes (clear, overcast, drizzle, rainy, hail, hailstorm): one tuning table for sky tint, light level, rain and the very soft rain fog.

import { Color } from "three";

export const WEATHER_MODES = ["clear", "overcast", "drizzle", "rainy", "hail", "hailstorm"] as const;
export type WeatherMode = typeof WEATHER_MODES[number];

export interface WeatherSettings {
   label: string;
   /** 0–1: how much the sky and ground light lose their color. */
   desaturate: number;
   /** Optional desaturation override for the canvas background gradient. */
   skyDesaturate?: number;
   /** Brightness multiplier for the sky gradient. */
   darken: number;
   /** Multiplier for direct sun light; clouds scatter it. */
   sun: number;
   /** Multiplier for ambient light; raised a bit to compensate for the dimmer sun. */
   ambient: number;
   /** Dappled sunlight strength in [0, 1]; clouds leave no sun patches. */
   sunlight: number;
   /** Falling rain streaks. */
   rain: boolean;
   /** Share of the full rain density (1 = normal rain). */
   rainDensity: number;
   /** Bouncing hail stones. */
   hail: boolean;
   /** Relative intensity of depth fog and drifting mist, in [0, 1]. Zero disables both. */
   fog: number;
}

export const WEATHER_SETTINGS: Record<WeatherMode, WeatherSettings> = {
   clear: { label: "Despejado", desaturate: 0, darken: 1, sun: 1, ambient: 1, sunlight: 1, rain: false, rainDensity: 1, hail: false, fog: 0 },
   overcast: { label: "Nublado", desaturate: 0.65, skyDesaturate: 0.98, darken: 0.88, sun: 0.35, ambient: 1.08, sunlight: 0.1, rain: false, rainDensity: 1, hail: false, fog: 0.45 },
   drizzle: { label: "Lluvia suave", desaturate: 0.7, darken: 0.82, sun: 0.28, ambient: 1.04, sunlight: 0.03, rain: true, rainDensity: 1 / 3, hail: false, fog: 0.5 },
   rainy: { label: "Lluvioso", desaturate: 0.8, darken: 0.74, sun: 0.2, ambient: 1, sunlight: 0, rain: true, rainDensity: 1, hail: false, fog: 0.7 },
   hail: { label: "Granizo", desaturate: 0.75, darken: 0.76, sun: 0.2, ambient: 1, sunlight: 0, rain: false, rainDensity: 1, hail: true, fog: 0.6 },
   hailstorm: { label: "Granizo y lluvia", desaturate: 0.82, darken: 0.72, sun: 0.15, ambient: 1, sunlight: 0, rain: true, rainDensity: 1, hail: true, fog: 0.75 },
};

export function weatherSettings(mode?: WeatherMode): WeatherSettings {
   return WEATHER_SETTINGS[mode ?? "clear"];
}

const grey = new Color();
/** Pulls a color toward its own luminance (gray) and darkens it. */
export function tintForWeather(color: string, weather: WeatherSettings, desaturate = weather.desaturate) {
   const c = new Color(color);
   const luminance = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
   grey.setRGB(luminance, luminance * 1.02, luminance * 1.08);
   return `#${c.lerp(grey, desaturate).multiplyScalar(weather.darken).getHexString()}`;
}



