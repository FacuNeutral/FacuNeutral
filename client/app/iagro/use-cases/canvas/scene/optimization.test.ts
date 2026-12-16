import { describe, expect, it } from "vitest";
import { optimizationSchema, type Scenario, type SceneObject } from "../data/scenarioSchema";
import { DEFAULT_OPTIMIZATION, OPTIMIZATION_MODES, functionalBounds, isFunctionalObjectSupported, objectBounds, optimizationPolicy, protectedBounds } from "./optimization";
import database from "../data/scenarios.json";

describe("manual scenario optimization policy", () => {
   it("retains every tile in the saved farm and house envelope", () => {
      const scene = database.scenarios.find(scene => scene.id === "main-3") as Scenario;
      const crop = functionalBounds(scene), house = objectBounds(scene.objects.find(object => object.object === "house")!);
      const pen = protectedBounds(scene);
      expect(crop).toEqual({
         minX: Math.max(scene.bounds!.minX, Math.min(pen.minX, house.minX)),
         maxX: Math.min(scene.bounds!.maxX, Math.max(pen.maxX, house.maxX)),
         minZ: Math.max(scene.bounds!.minZ, Math.min(pen.minZ, house.minZ)),
         maxZ: Math.min(scene.bounds!.maxZ, Math.max(pen.maxZ, house.maxZ)),
      });
      expect(protectedBounds(scene)).toEqual(pen);
   });

   it("clamps rotated and scaled house coverage to the map and ignores exterior houses", () => {
      const house: SceneObject = { id: "house", object: "house", variant: "brick-terracotta", position: [-9, 0, -9], rotation: 90, size: 1.3, free: false };
      const scene: Scenario = { id: "crop", name: "Crop", hour: 12, ground: "grass", tiles: 20, objects: [house], optimization: { ...DEFAULT_OPTIMIZATION, protectedBounds: { minX: 0, maxX: 2, minZ: 0, maxZ: 2 } } };
      const crop = functionalBounds(scene);
      expect(crop.minX).toBeGreaterThanOrEqual(-10);
      expect(crop.minZ).toBeGreaterThanOrEqual(-10);
      expect(crop.minX).toBeLessThan(0);
      expect(crop.minZ).toBeLessThan(0);
      expect(functionalBounds({ ...scene, objects: [{ ...house, position: [1000, 0, 1000] }] })).toEqual({ minX: 0, maxX: 2, minZ: 0, maxZ: 2 });
      expect(functionalBounds({ ...scene, objects: [] })).toEqual({ minX: 0, maxX: 2, minZ: 0, maxZ: 2 });
   });

   it("hides unsupported roots even when a canopy overlaps the retained terrain", () => {
      const scene: Scenario = { id: "support", name: "Support", hour: 12, ground: "grass", tiles: 10, objects: [], bounds: { minX: 0, maxX: 2, minZ: 0, maxZ: 2 }, terrainCells: { "1,1": { present: false } } };
      const tree: SceneObject = { id: "tree", object: "tree", position: [-1.5, 0, 0], size: 3, rotation: 0, free: false };
      expect(isFunctionalObjectSupported(tree, scene)).toBe(false);
      expect(isFunctionalObjectSupported({ ...tree, position: [0, 0, 0] }, scene)).toBe(true);
      expect(isFunctionalObjectSupported({ ...tree, position: [1.5, 0, 1.5] }, scene)).toBe(false);
      const fence: SceneObject = { ...tree, object: "enclosure", variant: "metal-fence", size: 3, position: [0, 0, 0] };
      expect(isFunctionalObjectSupported(fence, scene)).toBe(false);
   });

   it("keeps tiny functional crops valid", () => {
      const scene: Scenario = { id: "tiny", name: "Tiny", hour: 12, ground: "grass", tiles: 1, objects: [] };
      expect(functionalBounds(scene)).toEqual({ minX: 0, maxX: 0, minZ: 0, maxZ: 0 });
   });

   it("defines the four requested modes with fixed DPR and rendering policies", () => {
      expect(OPTIMIZATION_MODES.map(({ id, dpr, reduced, outlines }) => ({ id, dpr, reduced, outlines }))).toEqual([
         { id: "default", dpr: 1.25, reduced: false, outlines: false },
         { id: "full-view", dpr: 1, reduced: false, outlines: false },
         { id: "optimized", dpr: 1.25, reduced: true, outlines: true },
         { id: "full-zoom", dpr: 1.5, reduced: true, outlines: false },
      ]);
   });
   it("uses default mode for unconfigured and legacy optimization settings", () => {
      expect(optimizationSchema.parse({})).toEqual(DEFAULT_OPTIMIZATION);
      const migrated = optimizationSchema.parse({ enabled: true, automaticDpr: true, startZoom: 52, endZoom: 130, dpr: [1, 1.25, 1.5], lineColor: "#aa33ee" });
      expect(migrated).toEqual({ ...DEFAULT_OPTIMIZATION, lineColor: "#aa33ee" });
      expect(optimizationPolicy(migrated.mode).reduced).toBe(false);
   });
   it("round-trips the selected mode and outline controls", () => {
      const settings = { ...DEFAULT_OPTIMIZATION, mode: "optimized", lineWidth: 4, protectedBounds: { minX: -2, maxX: 5, minZ: -4, maxZ: 8 } };
      expect(optimizationSchema.parse(JSON.parse(JSON.stringify(settings)))).toEqual(settings);
   });
   it("rejects unknown modes, invalid bounds and unsupported line widths", () => {
      expect(optimizationSchema.safeParse({ mode: "automatic" }).success).toBe(false);
      expect(optimizationSchema.safeParse({ lineWidth: 0 }).success).toBe(false);
      expect(optimizationSchema.safeParse({ protectedBounds: { minX: 5, maxX: -5, minZ: 0, maxZ: 1 } }).success).toBe(false);
   });
});
