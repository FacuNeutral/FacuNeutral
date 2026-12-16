import type { OptimizationSettings, Scenario, SceneObject } from "../data/scenarioSchema";
import { footprint } from "./config/editorPlacement";
import { sceneBounds } from "./terrain/sceneBounds";
import { TILE_SIZE } from "./terrain/terrain.types";
import { objectTerrainSupport, scenarioSurface } from "./terrain/terrainSurface";

export const DEFAULT_OPTIMIZATION: OptimizationSettings = {
   mode: "default", lineColor: "#a855f7", lineWidth: 2.5,
};
export type CellBounds = ReturnType<typeof sceneBounds>;
export const containsCell = (b: CellBounds, x: number, z: number) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;

/** Enclosures define the area marked in the reference, with one tile of breathing room. */
export function protectedBounds(scene: Scenario): CellBounds {
   const full = sceneBounds(scene);
   if (scene.optimization?.protectedBounds) {
      const requested = scene.optimization.protectedBounds;
      const clampX = (x: number) => Math.max(full.minX, Math.min(full.maxX, x));
      const clampZ = (z: number) => Math.max(full.minZ, Math.min(full.maxZ, z));
      return { minX: clampX(requested.minX), maxX: clampX(requested.maxX), minZ: clampZ(requested.minZ), maxZ: clampZ(requested.maxZ) };
   }
   const enclosures = scene.objects.filter(o => o.object === "enclosure" && !o.variant?.startsWith("metal-"));
   if (!enclosures.length) return sceneBounds(scene);
   const boxes = enclosures.map(objectBounds);
   return {
      minX: Math.max(full.minX, Math.floor(Math.min(...boxes.map(b => b.minX))) - 1),
      maxX: Math.min(full.maxX, Math.ceil(Math.max(...boxes.map(b => b.maxX))) + 1),
      minZ: Math.max(full.minZ, Math.floor(Math.min(...boxes.map(b => b.minZ))) - 1),
      maxZ: Math.min(full.maxZ, Math.ceil(Math.max(...boxes.map(b => b.maxZ))) + 1),
   };
}

/** Inclusive tile coverage, including asymmetric pivots and rotated footprints. */
export function objectBounds(object: SceneObject): CellBounds {
   const b = footprint(object), [x, , z] = object.position;
   return { minX: Math.ceil((x + b.minX) / TILE_SIZE - 0.5 + 1e-5), maxX: Math.floor((x + b.maxX) / TILE_SIZE + 0.5 - 1e-5),
      minZ: Math.ceil((z + b.minZ) / TILE_SIZE - 0.5 + 1e-5), maxZ: Math.floor((z + b.maxZ) / TILE_SIZE + 0.5 - 1e-5) };
}
export const intersects = (a: CellBounds, b: CellBounds) => a.minX <= b.maxX && a.maxX >= b.minX && a.minZ <= b.maxZ && a.maxZ >= b.minZ;

/** Keep the complete farm/house tile envelope, clamped to the authored map. */
export function functionalBounds(scene: Scenario): CellBounds {
   const full = sceneBounds(scene), keep = protectedBounds(scene);
   const houses = scene.objects.filter(object => object.object === "house").map(objectBounds)
      .filter(bounds => intersects(bounds, full));
   return {
      minX: Math.max(full.minX, Math.min(keep.minX, ...houses.map(bounds => bounds.minX))) + 0,
      maxX: Math.min(full.maxX, Math.max(keep.maxX, ...houses.map(bounds => bounds.maxX))),
      minZ: Math.max(full.minZ, Math.min(keep.minZ, ...houses.map(bounds => bounds.minZ))) + 0,
      maxZ: Math.min(full.maxZ, Math.max(keep.maxZ, ...houses.map(bounds => bounds.maxZ))),
   };
}

/** A grazing canopy is not ground support; fence spans must retain both endpoints. */
export function isFunctionalObjectSupported(object: SceneObject, scene: Scenario) {
   if (!scenarioSurface(scene, object.position[0], object.position[2]).supportsObjects) return false;
   return object.object !== "enclosure" || objectTerrainSupport(scene, object).supportsObjects;
}

/** An exterior house must not stay solid merely because its large footprint grazes the pen. */
export function isProtectedObject(object: SceneObject, keep: CellBounds) {
   return object.object === "house"
      ? containsCell(keep, Math.round(object.position[0] / TILE_SIZE), Math.round(object.position[2] / TILE_SIZE))
      : intersects(objectBounds(object), keep);
}
export type OptimizationMode = OptimizationSettings["mode"];
export const OPTIMIZATION_MODES = [
   { id: "default", label: "Default", dpr: 1.25, reduced: false, outlines: false },
   { id: "full-view", label: "Full view", dpr: 1, reduced: false, outlines: false },
   { id: "optimized", label: "Optimized", dpr: 1.25, reduced: true, outlines: true },
   { id: "full-zoom", label: "Full zoom", dpr: 1.5, reduced: true, outlines: false },
] as const;

/** A saved manual mode is independent of camera position, orientation and zoom. */
export function optimizationPolicy(mode: OptimizationMode) {
   return OPTIMIZATION_MODES.find(option => option.id === mode) ?? OPTIMIZATION_MODES[0];
}
