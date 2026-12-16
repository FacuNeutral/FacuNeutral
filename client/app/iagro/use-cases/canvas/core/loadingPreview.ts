import type { Scenario, SceneObject } from "../data/scenarioSchema";
import { sceneBounds } from "../scene/terrain/sceneBounds";
import { scenarioSurface } from "../scene/terrain/terrainSurface";
import { TILE_SIZE } from "../scene/terrain/terrain.types";
import { sandboxDimensions } from "../scene/config/sandboxSizing";
import { objectSlot } from "../scene/config/editorPlacement";

/** Cheap data-only silhouettes appear before any model loader or geometry builder runs. */
export function terrainLoadingPreview(scene: Scenario, limit: number) {
   const b = sceneBounds(scene), points: number[] = [];
   for (let i = 0; i < limit; i++) {
      const x = (b.minX - .5 + ((i * .61803398875) % 1) * (b.maxX - b.minX + 1)) * TILE_SIZE;
      const z = (b.minZ - .5 + ((i * .75487766625) % 1) * (b.maxZ - b.minZ + 1)) * TILE_SIZE;
      const surface = scenarioSurface(scene, x, z);
      if (surface.present) points.push(x, Math.max(surface.height, surface.waterLevel ?? surface.height) + .025, z);
   }
   return new Float32Array(points);
}

export function objectLoadingPreview(objects: SceneObject[], limit: number) {
   if (!objects.length) return new Float32Array();
   const points = new Float32Array(limit * 3);
   for (let i = 0; i < limit; i++) {
      const object = objects[i % objects.length], d = sandboxDimensions(objectSlot(object));
      const u = ((i * .61803398875) % 1) - .5, v = (i * .75487766625) % 1;
      const angle = i * 2.39996323, rotation = object.rotation * Math.PI / 180;
      const x = Math.cos(angle) * d.width * object.size / 2, z = Math.sin(angle) * d.depth * object.size / 2;
      points[i * 3] = object.position[0] + x * Math.cos(rotation) - z * Math.sin(rotation);
      points[i * 3 + 1] = object.position[1] + (i % 3 ? v : u + .5) * d.height * object.size;
      points[i * 3 + 2] = object.position[2] + x * Math.sin(rotation) + z * Math.cos(rotation);
   }
   return points;
}
