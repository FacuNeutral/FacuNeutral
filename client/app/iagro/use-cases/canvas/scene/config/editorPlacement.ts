import type { SceneObject, Scenario } from "../../data/scenarioSchema";
import { sandboxDimensions, sandboxGeometry, sandboxScale } from "./sandboxSizing";
import { TILE_SIZE } from "../terrain/terrain.types";
import { sceneBounds } from "../terrain/sceneBounds";

export const objectSlot = (o: SceneObject) => ({ ...o, animation: "idle" as const });
export const isStructure = (o: Pick<SceneObject, "object">) => o.object === "enclosure" || o.object === "house";

/** Construction catalog membership is independent of grid and rotation constraints. */
export const editorLayer = (o: Pick<SceneObject, "object">) => isStructure(o) || o.object === "path-lantern" ? "structures" : "objects";

/** Bounds retain asymmetric model pivots, including the return on corner pieces. */
export function footprint(o: SceneObject) {
   const slot = objectSlot(o), geometry = sandboxGeometry(slot), scale = sandboxScale(slot);
   const d = sandboxDimensions(slot), b = geometry?.boundingBox;
   const points = (b ? [[b.min.x * scale, b.min.z * scale], [b.max.x * scale, b.min.z * scale], [b.min.x * scale, b.max.z * scale], [b.max.x * scale, b.max.z * scale]]
      : [[-d.width * o.size / 2, -d.depth * o.size / 2], [d.width * o.size / 2, -d.depth * o.size / 2],
         [-d.width * o.size / 2, d.depth * o.size / 2], [d.width * o.size / 2, d.depth * o.size / 2]])
      .map(([x, z]) => {
         switch (o.rotation) { case 90: return [z, -x]; case 180: return [-x, -z]; case 270: return [-z, x]; case 0: return [x, z]; }
         const angle = o.rotation * Math.PI / 180;
         return [x * Math.cos(angle) + z * Math.sin(angle), -x * Math.sin(angle) + z * Math.cos(angle)];
      });
   return { minX: Math.min(...points.map((p) => p[0])), maxX: Math.max(...points.map((p) => p[0])),
      minZ: Math.min(...points.map((p) => p[1])), maxZ: Math.max(...points.map((p) => p[1])) };
}

export function snapPosition(o: SceneObject, x: number, z: number): SceneObject["position"] {
   if ((o.free || o.object === "sensor-01" || o.object === "sensor-camera") && !isStructure(o)) return [x, o.position[1], z];
   if (o.object === "enclosure") {
      // Both centerlines and segment endpoints lie on the terrain edge lattice.
      const edge = (v: number) => Math.round((v + TILE_SIZE / 2) / TILE_SIZE) * TILE_SIZE - TILE_SIZE / 2;
      if (o.variant === "metal-fence") {
         const center = (v: number) => Math.round(v / TILE_SIZE) * TILE_SIZE;
         return o.rotation % 180 === 0 ? [center(x), o.position[1], edge(z)] : [edge(x), o.position[1], center(z)];
      }
      return [edge(x), o.position[1], edge(z)];
   }
   const b = footprint(o);
   const snap = (v: number, min: number, max: number) => {
      const cells = Math.max(1, Math.ceil((max - min - 1e-6) / TILE_SIZE));
      const offset = (cells % 2 === 0 ? TILE_SIZE / 2 : 0) - (min + max) / 2;
      return Math.round((v - offset) / TILE_SIZE) * TILE_SIZE + offset;
   };
   return [snap(x, b.minX, b.maxX), o.position[1], snap(z, b.minZ, b.maxZ)];
}

/** Placement is constrained by terrain bounds; overlaps are allowed in every mode. */
export function canPlace(candidate: SceneObject, _objects: SceneObject[], tiles: number, area?: Scenario["bounds"]) {
   const bounds = footprint(candidate), [x, , z] = candidate.position;
   const b = sceneBounds({ tiles, bounds: area });
   const minX = (b.minX - 0.5) * TILE_SIZE, maxX = (b.maxX + 0.5) * TILE_SIZE, minZ = (b.minZ - 0.5) * TILE_SIZE, maxZ = (b.maxZ + 0.5) * TILE_SIZE;
   return x + bounds.minX >= minX && x + bounds.maxX <= maxX && z + bounds.minZ >= minZ && z + bounds.maxZ <= maxZ;
}
