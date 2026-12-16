import type { Scenario, SceneObject } from "../../data/scenarioSchema";
import { lanternPostOptions } from "./pathLanterns";
import { objectTerrainSupport } from "../terrain/terrainSurface";
import { TILE_SIZE } from "../terrain/terrain.types";

/** Mount lanterns while moving near a fence post; unrelated placements stay untouched. */
export function mountLanternOnNearbyPost(scene: Scenario, object: SceneObject): SceneObject {
   if (object.object !== "path-lantern") return object;
   let distance = TILE_SIZE / 2;
   let nearest: ReturnType<typeof lanternPostOptions>[number] | undefined;
   for (const candidate of lanternPostOptions(scene.objects, [])) {
      const [x, , z] = candidate.placement.position!;
      const next = Math.hypot(x - object.position[0], z - object.position[2]);
      if (next <= distance) { nearest = candidate; distance = next; }
   }
   if (!nearest) return object;
   const fence = scene.objects.find(entry => entry.id === nearest.anchor.fenceId)!;
   const position: SceneObject["position"] = [...nearest.placement.position!];
   // Rendering adds each object's ground support independently, including at tile edges.
   position[1] += objectTerrainSupport(scene, fence).height - objectTerrainSupport(scene, { ...object, position }).height;
   return { ...object, position, rotation: fence.rotation, free: true };
}
