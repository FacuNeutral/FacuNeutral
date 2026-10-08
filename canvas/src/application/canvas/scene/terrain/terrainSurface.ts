import type { Scenario, TerrainCell } from "../../data/scenarioSchema";
import { TILE_SIZE } from "./terrain.types";
import { tileHeight } from "./terrainHeight";
import { sceneBounds } from "./sceneBounds";
import type { SceneObject } from "../../data/scenarioSchema";
import { footprint } from "../config/editorPlacement";

/** Uses the same diagonal as the rendered facets; edits translate the entire profile. */
export function cellSurfaceHeight(cell: TerrainCell | undefined, u: number, v: number, fallback: number) {
   if (!cell?.surface) return cell?.height ?? fallback;
   const px = Math.max(0, Math.min(4, u * 4)), pz = Math.max(0, Math.min(4, v * 4));
   const x = Math.min(3, Math.floor(px)), z = Math.min(3, Math.floor(pz)), a = px - x, b = pz - z;
   const h = cell.surface, i = z * 5 + x;
   // Terraces have vertical risers; ramps and banks retain triangular interpolation.
   if (cell.profile === "terrace") return h[Math.min(4, Math.floor(pz)) * 5 + Math.min(4, Math.floor(px))] + (cell.height ?? h[12]) - h[12];
   const value = a + b <= 1 ? h[i] + a * (h[i + 1] - h[i]) + b * (h[i + 5] - h[i])
      : h[i + 6] + (1 - a) * (h[i + 5] - h[i + 6]) + (1 - b) * (h[i + 1] - h[i + 6]);
   return value + (cell.height ?? h[12]) - h[12];
}
export function scenarioSurface(scene: Scenario, x: number, z: number) {
   const ix = Math.round(x / TILE_SIZE), iz = Math.round(z / TILE_SIZE), b = sceneBounds(scene);
   const cell = scene.terrainCells?.[`${ix},${iz}`];
   const present = ix >= b.minX && iz >= b.minZ && ix <= b.maxX && iz <= b.maxZ && cell?.present !== false;
   const height = cellSurfaceHeight(cell, x / TILE_SIZE - ix + 0.5, z / TILE_SIZE - iz + 0.5,
      tileHeight(scene.relief ?? "flat", ix, iz, scene.seed ?? 1));
   return { present, height, waterLevel: cell?.waterLevel, supportsObjects: present && (cell?.waterLevel === undefined || height >= cell.waterLevel) };
}

/** Structures require support across their footprint; organic pieces use their root. */
export function objectTerrainSupport(scene: Scenario, object: SceneObject) {
   const center = scenarioSurface(scene, object.position[0], object.position[2]);
   if (scene.terrainStyle !== "illustrated" || !["house", "enclosure", "supply-system", "nesting-box"].includes(object.object)) return center;
   const b = footprint(object), surfaces = [center];
   for (const x of [b.minX + 0.02, b.maxX - 0.02]) for (const z of [b.minZ + 0.02, b.maxZ - 0.02])
      surfaces.push(scenarioSurface(scene, object.position[0] + x, object.position[2] + z));
   return { ...center, height: Math.max(...surfaces.map(s => s.height)), supportsObjects: surfaces.every(s => s.supportsObjects) };
}
