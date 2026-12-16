//* @type Helper
//* @context Canvas
//* @utility Rain puddle placement: seeded automatic spots that avoid buildings, water and slopes, plus the validity check used when editing them by hand.

import type { Puddle, Scenario } from "../../data/scenarioSchema";
import { footprint } from "../config/editorPlacement";
import { TILE_SIZE } from "./terrain.types";
import { sceneBounds } from "./sceneBounds";
import { scenarioSurface } from "./terrainSurface";

export const PUDDLE_RADIUS: readonly [min: number, max: number] = [0.22, 0.5];
export const MAX_PUDDLES = 150;
/** Share of eligible tiles that get an automatic puddle. */
const TILE_CHANCE = 0.05;
/** Objects that block puddles; animals, plants and flowers do not. */
const BLOCKING_OBJECTS = new Set(["house", "enclosure", "nesting-box", "supply-system", "tree", "rock", "cube"]);
/** Extra clearance, in world units, around blocking objects. */
const MARGIN = 0.2;

function hash(a: number, b: number, c: number) {
   let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647);
   h = Math.imul(h ^ (h >>> 13), 1274126177);
   return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

type PuddleScene = Pick<Scenario, "tiles" | "bounds" | "terrainCells" | "relief" | "seed" | "objects" | "terrainStyle">;

/** True when a puddle of `radius` fits at (x, z): on flat dry ground and outside every building footprint. */
export function canPlacePuddle(scene: PuddleScene, x: number, z: number, radius: number, manual = false) {
   const b = sceneBounds(scene), full = scene as Scenario;
   const heights: number[] = [];
   for (const [dx, dz] of [[0, 0], [radius, 0], [-radius, 0], [0, radius], [0, -radius]]) {
      const px = x + dx, pz = z + dz, ix = Math.round(px / TILE_SIZE), iz = Math.round(pz / TILE_SIZE);
      const cell = scene.terrainCells?.[`${ix},${iz}`];
      if (ix < b.minX || ix > b.maxX || iz < b.minZ || iz > b.maxZ) return false;
      if (cell?.present === false) return false;
      if (manual) continue;
      if (cell?.waterLevel !== undefined || cell?.vegetation) return false;
      heights.push(scenarioSurface(full, px, pz).height);
   }
   // Hand placement ignores slopes, water and buildings: only the terrain limits apply.
   if (manual) return true;
   if (Math.max(...heights) - Math.min(...heights) > 0.04) return false;
   return !scene.objects.some((o) => {
      if (!BLOCKING_OBJECTS.has(o.object)) return false;
      const f = footprint(o), m = radius + MARGIN;
      return x > o.position[0] + f.minX - m && x < o.position[0] + f.maxX + m && z > o.position[2] + f.minZ - m && z < o.position[2] + f.maxZ + m;
   });
}

/** Deterministic automatic puddles for a scenario; the same scene always yields the same spots. */
export function generatePuddles(scene: PuddleScene): Puddle[] {
   const b = sceneBounds(scene), seed = scene.seed ?? 1, result: Puddle[] = [];
   for (let ix = b.minX; ix <= b.maxX && result.length < MAX_PUDDLES; ix++) for (let iz = b.minZ; iz <= b.maxZ && result.length < MAX_PUDDLES; iz++) {
      if (hash(ix, iz, seed) >= TILE_CHANCE) continue;
      const x = (ix + (hash(ix, iz, seed + 1) - 0.5) * 0.6) * TILE_SIZE, z = (iz + (hash(ix, iz, seed + 2) - 0.5) * 0.6) * TILE_SIZE;
      const radius = PUDDLE_RADIUS[0] + (PUDDLE_RADIUS[1] - PUDDLE_RADIUS[0]) * hash(ix, iz, seed + 3);
      if (canPlacePuddle(scene, x, z, radius)) result.push({ x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, radius: Math.round(radius * 100) / 100 });
   }
   return result;
}

/** Hand-edited puddles when the scenario has them, otherwise the automatic ones. */
export function resolvePuddles(scene: PuddleScene & Pick<Scenario, "puddles">): Puddle[] {
   return scene.puddles ?? generatePuddles(scene);
}

/** Random size for a hand-placed puddle, in world units. */
export function randomPuddleRadius(random: () => number = Math.random) {
   return Math.round((PUDDLE_RADIUS[0] + (PUDDLE_RADIUS[1] - PUDDLE_RADIUS[0]) * random()) * 100) / 100;
}

/** Each puddle plus 2–4 small splashes around it; splashes that would touch a building, water or a slope are dropped. */
export function withSatellites(scene: PuddleScene, puddles: Puddle[]): Puddle[] {
   const result = [...puddles];
   puddles.forEach((p, index) => {
      const count = 2 + Math.floor(hash(index, Math.round(p.x * 100), 11) * 3);
      for (let k = 0; k < count; k++) {
         const h = (n: number) => hash(index * 7 + k, Math.round(p.z * 100), n);
         const radius = Math.round(p.radius * (0.25 + 0.2 * h(1)) * 100) / 100;
         const angle = h(2) * Math.PI * 2, distance = p.radius * (1.1 + 0.5 * h(3)) + radius;
         const x = p.x + Math.cos(angle) * distance, z = p.z + Math.sin(angle) * distance;
         if (radius >= 0.05 && canPlacePuddle(scene, x, z, radius)) result.push({ x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, radius });
      }
   });
   return result;
}
