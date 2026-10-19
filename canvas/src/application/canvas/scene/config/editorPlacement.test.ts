import { describe, expect, it } from "vitest";
import { canPlace, editorLayer, isStructure, snapPosition, footprint } from "./editorPlacement";
import { databaseSchema, type SceneObject } from "../../data/scenarioSchema";
import { createScenarioDatabase } from "../../data/createScenarioDatabase";
import { MAIN_ENCLOSURE, MAIN_HOUSES } from "./mainScene";

const cube = (patch: Partial<SceneObject> = {}): SceneObject => ({ id: "a", object: "cube", position: [0, 0, 0], rotation: 0, size: 1, free: false, ...patch });
const seed = createScenarioDatabase();
describe("scenario editor placement", () => {
   it("includes lamps in construction while preserving free placement and diagonal rotation", () => {
      const lamp = cube({ object: "path-lantern", free: true, rotation: 45 });
      expect(editorLayer(lamp)).toBe("structures");
      expect(isStructure(lamp)).toBe(false);
      expect(snapPosition(lamp, 1.39, 2.99)).toEqual([1.39, 0, 2.99]);
      expect(databaseSchema.safeParse({ ...seed, scenarios: seed.scenarios.map(scene => scene.id === "testing" ? { ...scene, objects: [lamp] } : scene) }).success).toBe(true);
   });
   it("preserves original main placements, copies them to the river map and keeps other scenes empty", () => {
      const db = databaseSchema.parse(seed);
      expect(db.scenarios).toHaveLength(4);
      expect(db.scenarios[1].terrainStyle).toBe("riverbank");
      expect(db.scenarios[1].objects.length).toBeGreaterThan(0);
      expect(db.scenarios.slice(2).every((s) => s.objects.length === 0)).toBe(true);
      const original = [...Object.values(MAIN_ENCLOSURE).flat(), ...MAIN_HOUSES];
      expect(db.scenarios[0].objects).toHaveLength(original.length);
      for (const p of original) {
         const o = db.scenarios[0].objects.find((o) => o.id === p.id)!;
         expect([o.position[0], o.position[2]]).toEqual([p.position![0], p.position![2]]);
         expect(o.rotation).toBeCloseTo((p.rotationY ?? 0) * 180 / Math.PI);
      }
   });
   it("snaps normal objects but preserves free positions", () => {
      expect(snapPosition(cube(), 1.39, 2.99)).toEqual([1.5, 0, 3]);
      expect(snapPosition(cube({ free: true }), 1.39, 2.99)).toEqual([1.39, 0, 2.99]);
   });
   it("allows overlap in grid and free modes while rejecting floor overflow", () => {
      const other = cube({ id: "b" });
      expect(canPlace(cube(), [other], 27)).toBe(true);
      expect(canPlace(cube({ free: true }), [other], 27)).toBe(true);
      expect(canPlace(cube({ free: true, position: [30, 0, 0] }), [], 27)).toBe(false);
      expect(canPlace(cube({ position: [1.5, 0, 0] }), [other], 27)).toBe(true);
   });
   it("uses the actual asymmetric edges of even-sized terrain", () => {
      expect(canPlace(cube({ position: [2.5, 0, 0], free: true }), [], 4)).toBe(false);
      expect(canPlace(cube({ position: [-3, 0, 0], free: true }), [], 4)).toBe(true);
   });
   it("structures remain edge-aligned even with the free flag", () => {
      for (const rotation of [0, 90, 180, 270] as const) {
         const o = cube({ object: "enclosure", variant: "wall", free: true, rotation });
         const p = snapPosition(o, 2.33, -4.87);
         expect((p[0] + 0.75) / 1.5).toBe(Math.round((p[0] + 0.75) / 1.5));
         expect((p[2] + 0.75) / 1.5).toBe(Math.round((p[2] + 0.75) / 1.5));
      }
   });
   it("allows shared enclosure posts, overlapping copies and crossings", () => {
      const fence = cube({ object: "enclosure", variant: "fence", position: [0.75, 0, -0.75] });
      expect(canPlace(fence, [{ ...fence, id: "b", position: [3.75, 0, -0.75] }], 27)).toBe(true);
      expect(canPlace(fence, [{ ...fence, id: "b" }], 27)).toBe(true);
      expect(canPlace(fence, [{ ...fence, id: "b", rotation: 90 }], 27)).toBe(true);
   });
   it("rotates asymmetric corner bounds exactly", () => {
      const o = cube({ object: "enclosure", variant: "wall-corner" });
      const a = footprint(o), b = footprint({ ...o, rotation: 90 });
      expect(b.minX).toBe(a.minZ); expect(b.maxZ).toBe(-a.minX);
   });
   it("projects all four footprint corners for diagonal rotation", () => {
      const bounds = footprint(cube({ rotation: 45 }));
      expect(bounds.maxX - bounds.minX).toBeCloseTo(Math.SQRT2);
      expect(bounds.maxZ - bounds.minZ).toBeCloseTo(Math.SQRT2);
   });
   it("rejects malformed databases and imprecise orientations", () => {
      expect(databaseSchema.safeParse({ ...seed, scenarios: seed.scenarios.slice(1) }).success).toBe(false);
      const db = structuredClone(seed);
      Object.assign(db.scenarios[0].objects[0], { rotation: 45 });
      expect(databaseSchema.safeParse(db).success).toBe(false);
   });
});

