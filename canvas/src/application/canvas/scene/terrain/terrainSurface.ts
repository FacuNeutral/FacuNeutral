import type { Scenario, TerrainCell } from "../../data/scenarioSchema";
import { TILE_SIZE } from "./terrain.types";
import { groundRipple, tileHeight } from "./terrainHeight";
import { sceneBounds } from "./sceneBounds";
import type { SceneObject } from "../../data/scenarioSchema";
import { footprint } from "../config/editorPlacement";

export function resolveUndulation(scene: Pick<Scenario, "undulation" | "terrainStyle" | "seed">) {
   return scene.undulation ?? { enabled: scene.terrainStyle === "riverbank", intensity: 0.35, seed: scene.seed ?? 1 };
}

/** Build a transient profile; disabling the effect restores the authored terrain exactly. */
export function undulatingCell(scene: Pick<Scenario, "undulation" | "terrainStyle" | "seed" | "tiles" | "relief">, ix: number, iz: number, cell?: TerrainCell): TerrainCell | undefined {
   const settings = resolveUndulation(scene);
   if (!settings.enabled || settings.intensity === 0 || cell?.present === false || cell?.waterLevel !== undefined || cell?.profile === "terrace") return cell;
   const fallback = tileHeight(scene.relief ?? "flat", ix, iz, scene.seed ?? 1);
   const coastStart = -Math.floor(scene.tiles / 2) + scene.tiles - 6.5;
   const surface = Array.from({ length: 25 }, (_, i) => {
      const u = (i % 5) / 4, v = Math.floor(i / 5) / 4;
      const x = ix - 0.5 + u, z = iz - 0.5 + v;
      // Blend to zero before the existing beach so its shoreline and water remain intact.
      const t = scene.terrainStyle === "riverbank" ? Math.max(0, Math.min(1, coastStart - z)) : 1;
      const fade = t * t * (3 - 2 * t);
      return cellSurfaceHeight(cell, u, v, fallback) + groundRipple(x, z, settings.seed) * 0.36 * settings.intensity * fade;
   });
   return { ...cell, surface, height: surface[12] };
}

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
   const cell = undulatingCell(scene, ix, iz, scene.terrainCells?.[`${ix},${iz}`]);
   const present = ix >= b.minX && iz >= b.minZ && ix <= b.maxX && iz <= b.maxZ && cell?.present !== false;
   const height = cellSurfaceHeight(cell, x / TILE_SIZE - ix + 0.5, z / TILE_SIZE - iz + 0.5,
      tileHeight(scene.relief ?? "flat", ix, iz, scene.seed ?? 1));
   return { present, height, waterLevel: cell?.waterLevel, supportsObjects: present && (cell?.waterLevel === undefined || height >= cell.waterLevel) };
}

/** Structures require support across their footprint; organic pieces use their root. */
export function objectTerrainSupport(scene: Scenario, object: SceneObject) {
   const center = scenarioSurface(scene, object.position[0], object.position[2]);
   // Include endpoints so boundary pieces see both the garden floor and adjoining raised lawn.
   if (object.object !== "enclosure" && (scene.terrainStyle !== "illustrated" || !["house", "supply-system", "nesting-box"].includes(object.object))) return center;
   const b = footprint(object), surfaces = [center];
   for (const x of [b.minX + 0.02, b.maxX - 0.02]) for (const z of [b.minZ + 0.02, b.maxZ - 0.02])
      surfaces.push(scenarioSurface(scene, object.position[0] + x, object.position[2] + z));
   // Open fences rest on the lower enclosed floor; a raised lawn beside a post must not lift the entire span.
   const heights = surfaces.map(s => s.height);
   const lowerBoundary = object.object === "enclosure" && ["fence", "fence-corner", "gate", "metal-fence"].includes(object.variant ?? "fence");
   const height = lowerBoundary ? Math.min(...heights) : Math.max(...heights);
   return { ...center, height, supportsObjects: surfaces.every(s => s.supportsObjects) };
}
