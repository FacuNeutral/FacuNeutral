import type { Scenario, TerrainCell } from "../../data/scenarioSchema";
import { scenarioSurface } from "./terrainSurface";
import { TILE_SIZE } from "./terrain.types";

import { VEGETATION_TYPES, VEGETATION_LABELS, isTerrainVegetation, vegetationStages, type VegetationStage } from "../../shared/terrainVegetation";

export const MODULAR_TILES = [
   ...VEGETATION_TYPES.map(id => [id, VEGETATION_LABELS[id]] as const),
   ["bank", "Orilla suave"], ["water", "Agua del río"], ["water-slope", "Agua · pendiente lateral"],
   ["bank-raised", "Costa · elevación suave"], ["border", "Borde de piedras grandes"],
] as const;
export type ModularTileId = typeof MODULAR_TILES[number][0];
export const RIVER_LEVEL = -0.12;
export const RIVER_BED = -0.38;

/** Editable terrain pieces blend into the original ground level at their dry edges. */
export function createModularTile(id: ModularTileId, orientation: 0 | 90 | 180 | 270 = 0, growth: VegetationStage = 0): TerrainCell {
   if (isTerrainVegetation(id)) return { present: true, type: id === "tomatoes" || id === "wheat" || id === "sunflowers-dirt" ? "dirt" : "grass", height: 0,
      surface: Array(25).fill(0), profile: "flat", orientation, vegetation: id, ...(vegetationStages(id) ? { growth } : {}) };
   const surface: number[] = [];
   for (let z = 0; z <= 4; z++) for (let x = 0; x <= 4; x++) {
      let u = x / 4, v = z / 4;
      for (let turn = 0; turn < orientation / 90; turn++) [u, v] = [v, 1 - u];
      const t = Math.max(0, Math.min(1, (u - 0.25) / 0.75));
      let height = t === 1 ? 0 : RIVER_BED * (1 - t * t * (3 - 2 * t));
      if (id === "water") height = RIVER_BED;
      if (id === "water-slope") height = RIVER_BED + (RIVER_LEVEL - 0.04 - RIVER_BED) * u;
      if (id === "bank-raised") height += 0.4 * Math.sin(u * Math.PI) ** 2;
      if (id === "border") height = 0;
      surface.push(height);
   }
   return { present: true, type: "grass", height: surface[12], surface,
      orientation, variant: 0, profile: id === "water-slope" ? "slope" : id === "water" ? "river" : id === "border" ? "border" : "bank",
      ...(id === "border" ? {} : { waterLevel: RIVER_LEVEL }) };
}

/** Stamp a seeded organic basin with shared samples and unchanged dry perimeter heights. */
export function createMiniLake(scene: Scenario, ix: number, iz: number, radius: number, seed: number, population: "random" | "empty" | "frog" | "fish" = "random") {
   const cells = { ...scene.terrainCells }, start = -Math.floor(scene.tiles / 2);
   const angle = seed * 2.399, stretch = 0.78 + 0.12 * Math.sin(seed);
   const base = scenarioSurface(scene, ix * TILE_SIZE, iz * TILE_SIZE).height;
   const waterLevel = base + RIVER_LEVEL;
   for (let z = iz - radius; z <= iz + radius; z++) for (let x = ix - radius; x <= ix + radius; x++) {
      if (x < start || z < start || x >= start + scene.tiles || z >= start + scene.tiles) continue;
      const key = `${x},${z}`, original = cells[key];
      if (original?.present === false || original?.waterLevel !== undefined) continue;
      let changed = false;
      const surface: number[] = [];
      for (let v = 0; v <= 4; v++) for (let u = 0; u <= 4; u++) {
         const px = x - ix - 0.5 + u / 4, pz = z - iz - 0.5 + v / 4;
         const rx = px * Math.cos(angle) - pz * Math.sin(angle), rz = px * Math.sin(angle) + pz * Math.cos(angle);
         const theta = Math.atan2(rz, rx);
         const edge = radius * (0.85 + 0.08 * Math.sin(theta * 3 + seed) + 0.05 * Math.cos(theta * 5 - seed));
         const distance = Math.hypot(rx, rz / stretch) / edge;
         const t = Math.max(0, Math.min(1, (1 - distance) / 0.55));
         const h = scenarioSurface(scene, (x - 0.5 + u / 4) * TILE_SIZE, (z - 0.5 + v / 4) * TILE_SIZE).height;
         const depth = (0.5 + 0.08 * Math.sin(seed * 13)) * t * t * (3 - 2 * t);
         changed ||= depth > 0;
         surface.push(Math.max(-20, h - depth));
      }
      if (changed) cells[key] = { ...original, present: true, type: original?.type ?? (scene.ground === "context" ? "grass" : scene.ground), surface, height: surface[12],
         waterLevel, waterPopulation: population === "random" ? (["empty", "frog", "fish"] as const)[seed % 3] : population,
         profile: "bank", path: Array(25).fill(0) };
   }
   return cells;
}
