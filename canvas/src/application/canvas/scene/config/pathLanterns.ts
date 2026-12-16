import type { Scenario, SceneObject } from "../../data/scenarioSchema";
import type { EnvironmentPlacement } from "../../shared/environmentModel";
import { TILE_SIZE } from "../terrain/terrain.types";

/** Paired accents along both edges of the long path and the pond approach.
 * Anchors follow these existing posts when moved; deleting a fence removes its lamp. */
export const PATH_LANTERN_ANCHORS = [
   { fenceId: "path-metal--10--8-0--1", end: 1 },
   { fenceId: "path-metal--10--7-0-1", end: 1 },
   { fenceId: "path-metal--3--8-0--1", end: 1 },
   { fenceId: "path-metal--3--7-0-1", end: 1 },
   { fenceId: "path-metal-3--8-0--1", end: 1 },
   { fenceId: "path-metal-3--7-0-1", end: 1 },
   { fenceId: "path-metal-8--8-0--1", end: 1 },
   { fenceId: "path-metal-8--7-0-1", end: 1 },
   { fenceId: "path-metal-12--8-0--1", end: -1 },
   { fenceId: "path-metal-12--7-0-1", end: -1 },
   { fenceId: "path-metal-13--1--1-0", end: -1 },
   { fenceId: "path-metal-8-0-0--1", end: 1 },
   { fenceId: "path-metal-8-1-0-1", end: 1 },
   { fenceId: "path-metal-12-0-0--1", end: 1 },
   { fenceId: "path-metal-12-1-0-1", end: 1 },
] as const;

type LanternAnchor = NonNullable<Scenario["lanterns"]>[number];

/** Upgrade legacy fence decorations to ordinary, independently editable scene objects. */
export function materializePathLanterns(scene: Scenario): Scenario {
   const additions: SceneObject[] = pathLanternPlacements(scene.objects, scene.lanterns)
      .filter(placement => !scene.objects.some(object => object.id === placement.id))
      .map(placement => {
         const fence = scene.objects.find(object => object.variant === "metal-fence" && [-1, 1].some(end => placement.id === `lantern-${object.id}-${end}`))!;
         return { id: placement.id, object: "path-lantern", position: placement.position!, rotation: fence.rotation,
            size: placement.scale ?? 1, free: true };
      });
   return additions.length || scene.lanterns?.length ? { ...scene, objects: [...scene.objects, ...additions], lanterns: [] }
      : scene.lanterns ? scene : { ...scene, lanterns: [] };
}

export function objectLanternPlacements(objects: SceneObject[]) {
   return objects.filter(object => object.object === "path-lantern").map(object => ({
      id: object.id, position: object.position, rotationY: object.rotation * Math.PI / 180,
      scale: object.size, lightIntensity: object.lightIntensity ?? 1,
   }));
}

export function pathLanternPlacements(objects: SceneObject[], anchors: readonly LanternAnchor[] = PATH_LANTERN_ANCHORS): EnvironmentPlacement[] {
   const occupied = new Set<string>();
   return anchors.flatMap(({ fenceId, end }) => {
      const fence = objects.find(o => o.id === fenceId && o.variant === "metal-fence");
      if (!fence) return [];
      const angle = fence.rotation * Math.PI / 180;
      const offset = TILE_SIZE / 2 * fence.size * end;
      const position: [number, number, number] = [fence.position[0] + Math.cos(angle) * offset,
         fence.position[1] + 0.69 * fence.size, fence.position[2] - Math.sin(angle) * offset];
      const key = position.map(value => value.toFixed(4)).join(",");
      if (occupied.has(key)) return [];
      occupied.add(key);
      return [{ id: `lantern-${fenceId}-${end}`, position,
         rotationY: angle, scale: fence.size }];
   });
}

/** Existing anchors take priority where adjacent fences share a post. */
export function lanternPostOptions(objects: SceneObject[], anchors: readonly LanternAnchor[] = PATH_LANTERN_ANCHORS) {
   const candidates = [...anchors, ...PATH_LANTERN_ANCHORS, ...objects.filter(o => o.variant === "metal-fence").flatMap(o =>
      ([-1, 1] as const).map(end => ({ fenceId: o.id, end })))];
   const placements = pathLanternPlacements(objects, candidates);
   return placements.map(placement => ({ placement, anchor: candidates.find(anchor => placement.id === `lantern-${anchor.fenceId}-${anchor.end}`)! }));
}
