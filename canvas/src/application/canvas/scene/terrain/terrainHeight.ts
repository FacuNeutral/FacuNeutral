//* @type Helper
//* @context Canvas
//* @utility Deterministic height of each tile column for flat, mountain and ridge reliefs.

import { HEIGHT_STEP, type TerrainRelief } from "./terrain.types";

function hash(x: number, z: number, seed: number) {
   const n = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453;
   return n - Math.floor(n);
}

function valueNoise(x: number, z: number, seed: number) {
   const ix = Math.floor(x);
   const iz = Math.floor(z);
   const fx = x - ix;
   const fz = z - iz;
   const sx = fx * fx * (3 - 2 * fx);
   const sz = fz * fz * (3 - 2 * fz);
   const top = hash(ix, iz, seed) + (hash(ix + 1, iz, seed) - hash(ix, iz, seed)) * sx;
   const bottom = hash(ix, iz + 1, seed) + (hash(ix + 1, iz + 1, seed) - hash(ix, iz + 1, seed)) * sx;
   return top + (bottom - top) * sz;
}

/** Gentle signed ripples in tile coordinates, independent of the column relief. */
export function groundRipple(x: number, z: number, seed: number) {
   return (valueNoise(x * 0.65, z * 0.65, seed) - 0.5) * 0.75
      + (valueNoise(x * 1.3, z * 1.3, seed + 17) - 0.5) * 0.25;
}

function fbm(x: number, z: number, seed: number) {
   return valueNoise(x, z, seed) * 0.6 + valueNoise(x * 2.1, z * 2.1, seed + 1) * 0.28 + valueNoise(x * 4.3, z * 4.3, seed + 2) * 0.12;
}

function smoothstep(edge0: number, edge1: number, value: number) {
   const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
   return t * t * (3 - 2 * t);
}

/**
 * Height of the top of the tile at grid offset (ix, iz) from the origin tile, in world units.
 * The origin area is always kept at 0 so the reference chicken stands on flat ground.
 */
export function tileHeight(relief: TerrainRelief, ix: number, iz: number, seed = 1): number {
   if (relief === "flat") return 0;

   const flatZone = smoothstep(1.5, 6, Math.hypot(ix, iz));
   let height = 0;

   if (relief === "mountains") {
      const n = fbm(ix * 0.11, iz * 0.11, seed);
      height = Math.pow(Math.max(0, (n - 0.38) / 0.62), 1.4) * 14;
   } else {
      // Rotated and stretched coordinates give long ridges instead of round bumps.
      const u = (ix * 0.8 + iz * 0.6) * 0.22;
      const v = (iz * 0.8 - ix * 0.6) * 0.07;
      const ridged = 1 - Math.abs(fbm(u, v, seed + 5) * 2 - 1);
      height = Math.pow(ridged, 3) * 3.5;
   }

   return Math.round((height * flatZone) / HEIGHT_STEP) * HEIGHT_STEP;
}
