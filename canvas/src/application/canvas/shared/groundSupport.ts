import type { BufferGeometry } from "three";
import { TILE_SIZE, type TerrainRelief } from "../scene/terrain/terrain.types";
import { tileHeight } from "../scene/terrain/terrainHeight";

type Point = [number, number];
const supportCache = new WeakMap<BufferGeometry, Point[][]>();

/** Clip the projected contact face to a tile: a high tile under a canopy is not support. */
function clip(polygon: Point[], axis: 0 | 1, limit: number, sign: number) {
   const result: Point[] = [];
   polygon.forEach((a, i) => {
      const b = polygon[(i + 1) % polygon.length];
      const da = sign * (a[axis] - limit), db = sign * (b[axis] - limit);
      if (da <= 0) result.push(a);
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
         const t = da / (da - db);
         result.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
      }
   });
   return result;
}

/** Highest tile beneath an actual ground-contact triangle, independent of visual bounds. */
export function geometryGroundHeight(geometry: BufferGeometry, x: number, z: number, scale: number, relief: TerrainRelief, seed: number) {
   if (relief === "flat") return 0;
   let contacts = supportCache.get(geometry);
   if (!contacts) {
      const p = geometry.getAttribute("position");
      const bottom = geometry.boundingBox!.min.y;
      contacts = [];
      for (let i = 0; i < p.count; i += 3) {
         if ([0, 1, 2].every((corner) => Math.abs(p.getY(i + corner) - bottom) < 1e-6)) {
            contacts.push([0, 1, 2].map((corner): Point => [p.getX(i + corner), p.getZ(i + corner)]));
         }
      }
      // Pointed organic pieces can have a single lowest tip instead of a planar bottom.
      if (!contacts.length) for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) - bottom) < 1e-6) contacts.push([[p.getX(i), p.getZ(i)]]);
      supportCache.set(geometry, contacts);
   }
   let height = -Infinity;
   for (const contact of contacts) {
      const polygon = contact.map(([px, pz]): Point => [x + px * scale, z + pz * scale]);
      if (polygon.length === 1) {
         height = Math.max(height, tileHeight(relief, Math.round(polygon[0][0] / TILE_SIZE), Math.round(polygon[0][1] / TILE_SIZE), seed));
         continue;
      }
      const minX = Math.floor((Math.min(...polygon.map((p) => p[0])) + TILE_SIZE / 2) / TILE_SIZE);
      const maxX = Math.ceil((Math.max(...polygon.map((p) => p[0])) - TILE_SIZE / 2) / TILE_SIZE);
      const minZ = Math.floor((Math.min(...polygon.map((p) => p[1])) + TILE_SIZE / 2) / TILE_SIZE);
      const maxZ = Math.ceil((Math.max(...polygon.map((p) => p[1])) - TILE_SIZE / 2) / TILE_SIZE);
      for (let ix = minX; ix <= maxX; ix++) for (let iz = minZ; iz <= maxZ; iz++) {
         let intersection = clip(polygon, 0, ix * TILE_SIZE - TILE_SIZE / 2, -1);
         intersection = clip(intersection, 0, ix * TILE_SIZE + TILE_SIZE / 2, 1);
         intersection = clip(intersection, 1, iz * TILE_SIZE - TILE_SIZE / 2, -1);
         intersection = clip(intersection, 1, iz * TILE_SIZE + TILE_SIZE / 2, 1);
         const area = Math.abs(intersection.reduce((sum, a, i) => {
            const b = intersection[(i + 1) % intersection.length];
            return sum + a[0] * b[1] - b[0] * a[1];
         }, 0));
         if (area > 1e-10) height = Math.max(height, tileHeight(relief, ix, iz, seed));
      }
   }
   return Number.isFinite(height) ? height : tileHeight(relief, Math.round(x / TILE_SIZE), Math.round(z / TILE_SIZE), seed);
}
