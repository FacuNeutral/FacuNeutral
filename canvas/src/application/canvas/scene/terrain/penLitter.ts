import type { Scenario } from "../../data/scenarioSchema";
import { MAIN_GRID, mainGroundType } from "../config/mainScene";
import { sceneBounds } from "./sceneBounds";
import { scenarioSurface } from "./terrainSurface";
import { TILE_SIZE } from "./terrain.types";

export const DEFAULT_PEN_LITTER = { straw: 0.35, feathers: 0.18 };

/** The authored straw floor identifies the pen; older context maps use the farm layout. */
export function defaultLitterZones(scene: Scenario): Record<string, boolean> {
   const zones: Record<string, boolean> = {}, b = sceneBounds(scene);
   for (let x = b.minX; x <= b.maxX; x++) for (let z = b.minZ; z <= b.maxZ; z++) {
      const cell = scene.terrainCells?.[`${x},${z}`];
      const type = cell?.type ?? (scene.ground === "context" ? mainGroundType(x, z) : scene.ground);
      const legacyPen = scene.ground === "context" && x >= MAIN_GRID.penStart && x < MAIN_GRID.divider && z >= MAIN_GRID.back && z < MAIN_GRID.front;
      if ((type === "straw" || legacyPen) && scenarioSurface(scene, x * TILE_SIZE, z * TILE_SIZE).supportsObjects) zones[`${x},${z}`] = true;
   }
   return zones;
}

/** An explicit empty mask means no litter, while an absent mask covers the entire pen. */
export function resolveLitterZones(scene: Scenario) {
   return scene.penLitter?.zones ?? defaultLitterZones(scene);
}
