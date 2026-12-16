import { useEffect, useState } from "react";
import type { MetricId } from "../config/dashboard";

export interface SensorSample { second: number; seed: number }

// Bounds are relative to the authored reading, never to the previous sample.
export const sensorVariation: Record<MetricId, { amplitude: number; precision: number }> = {
   temperature: { amplitude: .4, precision: 1 }, feelsLike: { amplitude: .5, precision: 1 },
   indoorTemperature: { amplitude: .4, precision: 1 }, indoorFeelsLike: { amplitude: .5, precision: 1 },
   humidity: { amplitude: 2, precision: 1 }, indoorHumidity: { amplitude: 2, precision: 1 },
   wind: { amplitude: .4, precision: 1 }, gusts: { amplitude: .6, precision: 1 }, rain: { amplitude: .04, precision: 2 },
   ammonia: { amplitude: .3, precision: 1 }, particles: { amplitude: .4, precision: 1 },
   oxygen: { amplitude: .015, precision: 3 }, carbonDioxide: { amplitude: .002, precision: 3 },
   carbonMonoxide: { amplitude: .05, precision: 2 },
   water: { amplitude: .2, precision: 1 }, corn: { amplitude: .2, precision: 1 },
   signal: { amplitude: 1, precision: 0 }, latency: { amplitude: 1, precision: 0 },
   waterUse: { amplitude: .02, precision: 2 }, feedUse: { amplitude: .01, precision: 2 },
   online: { amplitude: 0, precision: 0 }, birds: { amplitude: 0, precision: 0 }, eggs: { amplitude: 0, precision: 0 },
};

export function sampleRandom(key: string, seed: number, index: number) {
   let hash = (seed ^ Math.imul(index, 1597334677)) >>> 0;
   for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619) >>> 0;
   hash = Math.imul(hash ^ (hash >>> 16), 2246822507);
   hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
   return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

/** Independent samples held for 2–4 seconds, without accumulated random walk. */
export function sampleSensor(id: MetricId, value: number, sample?: SensorSample, key: string = id) {
   const { amplitude, precision } = sensorVariation[id];
   if (!sample || !amplitude || !Number.isFinite(value)) return value;
   if ((id === "water" || id === "corn") && value === 100) return value;
   if (value === 0 && id !== "temperature" && id !== "feelsLike" && id !== "indoorTemperature" && id !== "indoorFeelsLike") return value;
   // Jitter each three-second slot by 0–1 seconds: adjacent samples remain
   // at least two seconds apart, including across slot boundaries.
   const phase = Math.floor(sampleRandom(key, sample.seed, -1) * 3);
   let cycle = Math.floor((sample.second - phase) / 3);
   const startsAt = phase + cycle * 3 + Math.floor(sampleRandom(`timing:${key}`, sample.seed, cycle) * 2);
   if (sample.second < startsAt) cycle--;
   // Overlapping averages limit the size of each step without intermediate
   // per-second changes, while always staying centered on the authored value.
   const offset = Array.from({ length: 4 }, (_, index) => sampleRandom(key, sample.seed, cycle - index) * 2 - 1)
      .reduce((sum, number) => sum + number, 0) / 4;
   const raw = value + amplitude * offset;
   const scale = 10 ** precision;
   const rounded = Math.round(raw * scale) / scale;
   const bounded = Math.max(value - amplitude, Math.min(value + amplitude, rounded));
   const physical = id === "signal" || id === "temperature" || id === "feelsLike" || id === "indoorTemperature" || id === "indoorFeelsLike"
      ? bounded : Math.max(0, bounded);
   const percent = id === "water" || id === "corn" || id === "humidity" || id === "indoorHumidity" || id === "oxygen";
   return Number((percent ? Math.min(100, physical) : physical).toFixed(precision + 1));
}

const sessionSeed = Math.floor(Math.random() * 4294967296);

export function useSensorSample(): SensorSample {
   const [second, setSecond] = useState(() => Math.floor(Date.now() / 1000));
   useEffect(() => {
      const timer = window.setInterval(() => setSecond(Math.floor(Date.now() / 1000)), 1000);
      return () => window.clearInterval(timer);
   }, []);
   return { second, seed: sessionSeed };
}
