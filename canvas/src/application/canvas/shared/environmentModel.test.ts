import { describe, expect, it } from "vitest";
import { Box3, Mesh, Vector3 } from "three";
import { ROCK_MODEL, ROCK_MODELS, createRockModel } from "../objects/environmental/rock/rockModel";
import { TREE_MODEL, TREE_MODELS, createTreeModel } from "../objects/environmental/tree/treeModel";
import { FLOWERS_MODEL, createFlowersModel } from "../objects/environmental/flowers/flowersModel";

describe("procedural environment geometry", () => {
   for (const model of [...Object.values(ROCK_MODELS), FLOWERS_MODEL]) {
      it(`${model.name} is grounded, finite and made of non-degenerate low-poly faces`, () => {
         const position = model.geometry.getAttribute("position");
         const normal = model.geometry.getAttribute("normal");
         const color = model.geometry.getAttribute("color");
         expect(position.count / 3).toBeLessThan(2000);
         expect(model.geometry.boundingBox!.min.y).toBeCloseTo(0, 6);
         expect(color.count).toBe(position.count);
         expect(normal.count).toBe(position.count);
         const a = new Vector3(), b = new Vector3(), c = new Vector3();
         for (let i = 0; i < position.count; i += 3) {
            a.fromBufferAttribute(position, i);
            b.fromBufferAttribute(position, i + 1);
            c.fromBufferAttribute(position, i + 2);
            const area = b.sub(a).cross(c.sub(a)).length();
            expect(Number.isFinite(area) && area > 1e-9).toBe(true);
            expect(new Vector3().fromBufferAttribute(normal, i).length()).toBeCloseTo(1, 5);
            // Flat normals and face colors must agree across every triangle.
            for (let corner = 1; corner < 3; corner++) {
               expect(normal.getX(i + corner)).toBeCloseTo(normal.getX(i), 5);
               expect(color.getX(i + corner)).toBe(color.getX(i));
            }
         }
      });
   }

   it("creates independent factory roots with shared resources and correct transformed bounds", () => {
      for (const factory of [createRockModel, createTreeModel, createFlowersModel]) {
         const first = factory(), second = factory();
         const mesh = first.children[0] as Mesh;
         expect(mesh.geometry).toBe((second.children[0] as Mesh).geometry);
         expect(mesh.material).toBe((second.children[0] as Mesh).material);
         first.position.set(3, 2, -1);
         expect(new Box3().setFromObject(first).min.y).toBeCloseTo(2, 6);
         expect(second.position.toArray()).toEqual([0, 0, 0]);
      }
   });

   it("preserves the stone surface while changing only moss coverage", () => {
      expect(ROCK_MODELS.moss.geometry.getAttribute("position").array).toEqual(ROCK_MODEL.geometry.getAttribute("position").array);
      expect(ROCK_MODELS.moss.geometry.getAttribute("color").array).not.toEqual(ROCK_MODEL.geometry.getAttribute("color").array);
      expect(ROCK_MODEL.geometry.getAttribute("position").count / 3).toBeGreaterThan(40);
   });

   it("distinguishes red apples from yellow peaches while preserving the supplied tree geometry", () => {
      const hasRed = (model: typeof TREE_MODEL) => {
         const colors = model.geometry.getAttribute("color");
         return Array.from({ length: colors.count }, (_, i) => i).some((i) => colors.getX(i) > colors.getY(i) * 8 && colors.getX(i) > colors.getZ(i) * 8);
      };
      expect(hasRed(TREE_MODELS.apple)).toBe(true);
      expect(hasRed(TREE_MODELS.peach)).toBe(false);
      expect(TREE_MODELS.peach.geometry.boundingBox!.max.y).toBeGreaterThan(2.9);
      expect(TREE_MODELS.peach.geometry.getAttribute("position").count).toBe(TREE_MODELS.apple.geometry.getAttribute("position").count);
      expect(TREE_MODELS.peach.geometry.getAttribute("position").array).toEqual(TREE_MODELS.apple.geometry.getAttribute("position").array);
   });
});
