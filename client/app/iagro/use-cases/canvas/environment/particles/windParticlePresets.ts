//* @type Config
//* @context Canvas
//* @utility Natural presets for wind-blown leaves, straw, grass, dust and pollen, plus seeded per-instance shader attributes.

import { Color } from "three";

export type WindParticleKind = "leaf" | "straw" | "grass" | "dust" | "pollen";

type Range = readonly [min: number, max: number];

export interface WindParticlePreset {
   /** Share of the mix; all shares add up to 1. */
   share: number;
   /** Quad width and length in world units (dust and pollen use width as diameter). */
   width: Range;
   length: Range;
   opacity: Range;
   /** Height above the ground at rest, in world units. */
   height: Range;
   /** How strongly the particle follows the wind (1 = wind speed). */
   drag: Range;
   /** Tumbling speed in radians per second; 0 keeps the particle facing the camera. */
   spin: Range;
   /** Vertical flutter amplitude. */
   flutter: number;
   /** Extra height gained during gusts, relative to the rest height. */
   lift: number;
   colors: readonly string[];
}

/** Shader index of each kind; dust and pollen (>= 3) are camera-facing billboards. */
export const WIND_PARTICLE_KINDS: readonly WindParticleKind[] = ["leaf", "straw", "grass", "dust", "pollen"];

export const WIND_PARTICLE_PRESETS: Record<WindParticleKind, WindParticlePreset> = {
   leaf: { share: 0.2, width: [0.17, 0.24], length: [0.26, 0.38], opacity: [0.9, 1], height: [0.2, 2.2], drag: [0.8, 1.05], spin: [1.4, 3.6], flutter: 0.22, lift: 0.9,
      colors: ["#7fa544", "#a7b84b", "#d9a441", "#c97a32", "#9a6233"] },
   straw: { share: 0.17, width: [0.035, 0.05], length: [0.3, 0.5], opacity: [0.85, 0.95], height: [0.08, 1.3], drag: [0.95, 1.2], spin: [0.8, 2.2], flutter: 0.1, lift: 1.1,
      colors: ["#e9c873", "#d6ae55", "#f2db92"] },
   grass: { share: 0.18, width: [0.05, 0.07], length: [0.24, 0.36], opacity: [0.85, 0.95], height: [0.06, 1.1], drag: [0.9, 1.15], spin: [1, 2.6], flutter: 0.12, lift: 1,
      colors: ["#6f9e3a", "#8ab24b", "#5b8a32", "#a3b85a"] },
   dust: { share: 0.28, width: [0.09, 0.18], length: [0, 0], opacity: [0.18, 0.35], height: [0.02, 0.8], drag: [1.15, 1.4], spin: [0, 0], flutter: 0.05, lift: 1.4,
      colors: ["#dcc8a3", "#cdb48c", "#e6d7b8"] },
   pollen: { share: 0.17, width: [0.05, 0.085], length: [0, 0], opacity: [0.55, 0.85], height: [0.4, 3], drag: [0.45, 0.7], spin: [0, 0], flutter: 0.32, lift: 0.4,
      colors: ["#fff2a8", "#ffe47a", "#fffbe2"] },
};

/** Hard cap of the instanced mesh; the visible count scales with the slider and scene area. */
export const MAX_WIND_PARTICLES = 2400;
/** Particles per square world unit at amount = 1. */
const DENSITY = 0.6;

export function windParticleCount(amount: number, area: number) {
   return Math.min(MAX_WIND_PARTICLES, Math.round(Math.min(1, Math.max(0, amount)) * DENSITY * area));
}

function seededRandom(seed: number) {
   let state = (Math.floor(seed) % 2147483646) + 1;
   return () => ((state = (state * 16807) % 2147483647) - 1) / 2147483646;
}

export interface WindParticleAttributes {
   /** x/z position as a box fraction, rest height, phase in [0, 1). */
   seed: Float32Array;
   /** kind index, width, length, opacity. */
   shape: Float32Array;
   /** drag, spin, flutter, lift. */
   motion: Float32Array;
   axis: Float32Array;
   /** Linear RGB. */
   color: Float32Array;
   kinds: WindParticleKind[];
}

/** Random kinds are interleaved, so any prefix (the visible count) keeps the natural mix. */
export function createWindParticleAttributes(count = MAX_WIND_PARTICLES, seed = 1): WindParticleAttributes {
   const random = seededRandom(seed * 7919 + 13);
   const between = ([min, max]: Range) => min + (max - min) * random();
   const result: WindParticleAttributes = {
      seed: new Float32Array(count * 4), shape: new Float32Array(count * 4), motion: new Float32Array(count * 4),
      axis: new Float32Array(count * 3), color: new Float32Array(count * 3), kinds: [],
   };
   const color = new Color();
   for (let i = 0; i < count; i++) {
      let pick = random(), index = 0;
      while (index < WIND_PARTICLE_KINDS.length - 1 && pick >= WIND_PARTICLE_PRESETS[WIND_PARTICLE_KINDS[index]].share) {
         pick -= WIND_PARTICLE_PRESETS[WIND_PARTICLE_KINDS[index]].share;
         index++;
      }
      const kind = WIND_PARTICLE_KINDS[index], preset = WIND_PARTICLE_PRESETS[kind];
      result.kinds.push(kind);
      // Low particles are more common, like debris skimming the ground.
      const height = preset.height[0] + (preset.height[1] - preset.height[0]) * random() ** 1.6;
      result.seed.set([random(), random(), height, random()], i * 4);
      result.shape.set([index, between(preset.width), between(preset.length), between(preset.opacity)], i * 4);
      result.motion.set([between(preset.drag), between(preset.spin), preset.flutter, preset.lift], i * 4);
      const ax = random() * 2 - 1, ay = random() * 2 - 1, az = random() * 2 - 1, len = Math.hypot(ax, ay, az) || 1;
      result.axis.set([ax / len, ay / len, az / len], i * 3);
      color.set(preset.colors[Math.floor(random() * preset.colors.length)]).multiplyScalar(0.9 + random() * 0.2);
      result.color.set([color.r, color.g, color.b], i * 3);
   }
   return result;
}
