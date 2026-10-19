// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { scenarioSchema, type SceneObject } from "../../data/scenarioSchema";
import { createScenarioDatabase } from "../../data/createScenarioDatabase";
import { objectTerrainSupport } from "../terrain/terrainSurface";
import { mountLanternOnNearbyPost } from "./lanternPlacement";

const lantern: SceneObject = { id: "lamp", object: "path-lantern", position: [0.7, 0, 0.1], rotation: 45, size: 0.8, free: true };
const fence: SceneObject = { id: "fence", object: "enclosure", variant: "metal-fence", position: [0, 0.2, 0], rotation: 0, size: 1, free: false };
const sceneWith = (objects: SceneObject[]) => scenarioSchema.parse({ ...createScenarioDatabase().scenarios[2], objects, undulation: { enabled: false, intensity: 0, seed: 1 } });

describe("automatic lantern post placement", () => {
   it("places a lantern directly above the nearest fence post instead of on the floor", () => {
      const scene = sceneWith([fence]);
      const before = structuredClone(scene);
      const mounted = mountLanternOnNearbyPost(scene, lantern);
      expect(mounted).toMatchObject({ ...lantern, position: [0.75, expect.closeTo(0.89), 0], rotation: 0 });
      expect(scene).toEqual(before);
      expect(lantern.position).toEqual([0.7, 0, 0.1]);
   });

   it("matches the rendered post height on uneven terrain and scaled rotated fences", () => {
      const scene = sceneWith([{ ...fence, rotation: 90, size: 2 }]);
      scene.terrainCells = { "0,-1": { height: 2 }, "0,0": { height: 0 } };
      const mounted = mountLanternOnNearbyPost(scene, { ...lantern, position: [0.1, 0, -1.4] });
      expect(mounted.position[0]).toBeCloseTo(0);
      expect(mounted.position[2]).toBeCloseTo(-1.5);
      expect(mounted.position[1] + objectTerrainSupport(scene, mounted).height).toBeCloseTo(
         fence.position[1] + objectTerrainSupport(scene, scene.objects[0]).height + 0.69 * 2,
      );
      expect(mounted).toMatchObject({ size: 0.8, rotation: 90, free: true });
   });

   it("preserves placement away from posts, without fences, and for other object types", () => {
      const scene = sceneWith([fence]);
      const far = { ...lantern, position: [3, 1.2, 3] as SceneObject["position"] };
      expect(mountLanternOnNearbyPost(scene, far)).toEqual(far);
      expect(mountLanternOnNearbyPost(sceneWith([]), lantern)).toEqual(lantern);
      const cube = { ...lantern, object: "cube" as const };
      expect(mountLanternOnNearbyPost(scene, cube)).toEqual(cube);
   });
});
