import { describe, expect, it } from "vitest";
import { Box3, Vector3 } from "three";
import { HOUSE_MODELS, createHouseModel } from "./house/houseModel";
import { NESTING_BOX_MODELS, createNestingBoxModel } from "./nesting-box/nestingBoxModel";

describe("low-poly reference props", () => {
   for (const model of [...Object.values(HOUSE_MODELS), ...Object.values(NESTING_BOX_MODELS)]) {
      it(`${model.name} has finite non-degenerate geometry and a grounded root within its budget`, () => {
         const p = model.geometry.getAttribute("position");
         const a = new Vector3(), b = new Vector3(), c = new Vector3();
         let minimumArea = Infinity;
         for (let i = 0; i < p.count; i += 3) {
            a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
            const area = b.sub(a).cross(c.sub(a)).length();
            expect(Number.isFinite(area)).toBe(true);
            minimumArea = Math.min(minimumArea, area);
         }
         expect(minimumArea).toBeGreaterThan(1e-12);
         expect(p.count / 3).toBeLessThan(model.name.startsWith("house") ? 10000 : 6000);
         expect(model.geometry.boundingBox!.min.y).toBeCloseTo(0, 6);
         expect(model.geometry.getAttribute("normal").count).toBe(p.count);
         expect(model.geometry.getAttribute("color").count).toBe(p.count);
         expect(model.geometry.userData.parts.length).toBeGreaterThan(20);
      });
   }

   it("adds bedding and exactly three eggs only to the requested nesting variant", () => {
      const names = (variant: keyof typeof NESTING_BOX_MODELS) => NESTING_BOX_MODELS[variant].geometry.userData.parts.map((p: { name: string }) => p.name);
      expect(names("soil").some((name: string) => name.startsWith("straw"))).toBe(false);
      expect(names("straw")).toContain("straw-bowl");
      expect(names("straw").some((name: string) => name.startsWith("egg-"))).toBe(false);
      expect(names("eggs").filter((name: string) => name.startsWith("egg-"))).toHaveLength(3);
   });

   it("creates independent roots that retain ground contact at every supported size", () => {
      for (const factory of [createHouseModel, createNestingBoxModel]) {
         for (const scale of [0.25, 1, 3]) {
            const root = factory(); root.scale.setScalar(scale); root.position.y = 2.5;
            expect(new Box3().setFromObject(root).min.y).toBeCloseTo(2.5, 6);
         }
      }
   });

   it("uses the same semantic parts for picking and exploded inspection", () => {
      const root = createNestingBoxModel("eggs");
      const runtime = root.userData.sculptRuntime;
      const ranges = NESTING_BOX_MODELS.eggs.geometry.userData.parts;
      const egg = ranges.find((part: { name: string }) => part.name === "egg-0");
      expect(runtime.pickPart(egg.start / 3)).toBe("egg-0");
      runtime.setExploded(1);
      expect(root.children.slice(1).map((part) => part.name)).toEqual(runtime.destructionGroups);
      expect(root.children[0].visible).toBe(false);
      runtime.setExploded(0);
      expect(root.children[0].visible).toBe(true);
      expect(root.children.slice(1).every((part) => !part.visible)).toBe(true);
   });
});
