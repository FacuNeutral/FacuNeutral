import type { SceneObject } from "../../data/scenarioSchema";
import { sandboxDimensions, sandboxGeometry, sandboxScale } from "./sandboxSizing";
import { TILE_SIZE } from "../terrain/terrain.types";

export const objectSlot = (o: SceneObject) => ({ ...o, animation: "idle" as const, secondary: [] });
export const isStructure = (o: Pick<SceneObject, "object">) => o.object === "enclosure" || o.object === "house";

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
   if (o.free && !isStructure(o)) return [x, o.position[1], z];
   if (o.object === "enclosure") {
      // Both centerlines and segment endpoints lie on the terrain edge lattice.
      const edge = (v: number) => Math.round((v + TILE_SIZE / 2) / TILE_SIZE) * TILE_SIZE - TILE_SIZE / 2;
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

export function canPlace(candidate: SceneObject, objects: SceneObject[], tiles: number) {
   const a = footprint(candidate), [x, , z] = candidate.position;
   const start = -Math.floor(tiles / 2);
   const min = (start - 0.5) * TILE_SIZE, max = (start + tiles - 0.5) * TILE_SIZE;
   if (x + a.minX < min || x + a.maxX > max || z + a.minZ < min || z + a.maxZ > max) return false;
   if (candidate.free && !isStructure(candidate)) return true;
   return !objects.some((other) => {
      if (other.id === candidate.id) return false;
      const b = footprint(other), [ox, , oz] = other.position;
      // Connected enclosure posts intentionally share a small join at their endpoints.
      const overlapX = Math.min(x + a.maxX, ox + b.maxX) - Math.max(x + a.minX, ox + b.minX);
      const overlapZ = Math.min(z + a.maxZ, oz + b.maxZ) - Math.max(z + a.minZ, oz + b.minZ);
      if (overlapX <= 1e-5 || overlapZ <= 1e-5) return false;
      if (candidate.object === "enclosure" && other.object === "enclosure") {
         const endpoints = (o: SceneObject): [number, number][] => {
            const c = Math.round(Math.cos(o.rotation * Math.PI / 180)), s = Math.round(Math.sin(o.rotation * Math.PI / 180));
            const local = o.variant?.endsWith("corner") ? [[-1.5, 0], [1.5, 0], [1.5, 3]] : [[-1.5, 0], [1.5, 0]];
            return local.map(([px, pz]) => [o.position[0] + (px * c + pz * s) * o.size, o.position[2] + (-px * s + pz * c) * o.size]);
         };
         if (overlapX <= 0.28 && overlapZ <= 0.28 && endpoints(candidate).some(([px, pz]) => endpoints(other).some(([qx, qz]) => Math.hypot(px - qx, pz - qz) < 1e-5))) return false;
      }
      return true;
   });
}
