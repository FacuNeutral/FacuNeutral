import { describe, expect, it } from "vitest";
import { TREE_MODELS, TREE_TRUNK_HEIGHT, TREE_TRUNK_RADIUS, peachMaterial } from "./treeModel";
import data from "../../../models/tree/tree-surfaces.json";
import { MeshStandardMaterial } from "three";

// Check the imported asset contract, rather than the old procedural topology.
describe("author's textured tree", () => {
   it("preserves UVs and geometry, grounds both variants and uses a realistic height", () => {
      for (const model of Object.values(TREE_MODELS)) {
         const positions = model.geometry.getAttribute("position");
         expect(positions.count).toBe(data.kinds.length * 3);
         expect(model.geometry.getAttribute("uv").count).toBe(positions.count);
         expect(Array.from(positions.array).every(Number.isFinite)).toBe(true);
         expect(model.geometry.boundingBox!.min.y).toBeCloseTo(0);
         expect(model.geometry.boundingBox!.max.y).toBeCloseTo(3.8);
      }
      expect(TREE_MODELS.peach.geometry.getAttribute("position").array).toEqual(TREE_MODELS.apple.geometry.getAttribute("position").array);
   });

   it("anchors the main trunk and keeps UV seams connected throughout the moving crown", () => {
      for (const model of Object.values(TREE_MODELS)) {
         const weights = model.geometry.getAttribute("vegetationWeight");
         const positions = model.geometry.getAttribute("position");
         const colors = model.geometry.getAttribute("color");
         expect(weights.count).toBe(colors.count);
         const sharedVertices = new Map<string, number>();
         let movingVertices = 0;
         let movingLowerLeft = 0, movingLowerRight = 0;
         for (let i = 0; i < weights.count; i++) {
            const key = `${positions.getX(i)},${positions.getY(i)},${positions.getZ(i)}`;
            if (sharedVertices.has(key)) expect(weights.getX(i)).toBe(sharedVertices.get(key));
            sharedVertices.set(key, weights.getX(i));
            const radius = Math.hypot(positions.getX(i), positions.getZ(i));
            if (positions.getY(i) <= TREE_TRUNK_HEIGHT && radius <= TREE_TRUNK_RADIUS) expect(weights.getX(i)).toBe(0);
            else if (weights.getX(i) > 0) movingVertices++;
            if (positions.getY(i) < 2.2 && weights.getX(i) > 0.04) {
               if (positions.getX(i) < -0.8) movingLowerLeft++;
               if (positions.getX(i) > 0.8) movingLowerRight++;
            }
         }
         expect(movingVertices).toBeGreaterThan(0);
         expect(movingLowerLeft).toBeGreaterThan(0);
         expect(movingLowerRight).toBeGreaterThan(0);
         data.kinds.forEach((kind, face) => {
            for (let corner = 0; corner < 3; corner++) {
               const i = face * 3 + corner;
               if (data.fruitFaces[face] && model === TREE_MODELS.peach) {
                  expect(colors.getY(i)).toBeGreaterThanOrEqual(colors.getX(i) * 0.299);
                  expect(colors.getY(i)).toBeLessThanOrEqual(colors.getX(i) * 0.721);
                  expect(colors.getZ(i)).toBeLessThanOrEqual(colors.getX(i) * 0.261);
               }
               if (kind === "wood" && model === TREE_MODELS.peach) {
                  const original = TREE_MODELS.apple.geometry.getAttribute("color");
                  expect(colors.getZ(i)).toBeCloseTo(original.getZ(i) * 1.25);
               }
            }
         });
         expect(data.kinds).toContain("leaf");
         expect(data.kinds).toContain("wood");
         expect(data.kinds).toContain("fruit");
      }
   });

   it("retains texture detail when recoloring the peach material", () => {
      const material = peachMaterial(new MeshStandardMaterial());
      const shader = { vertexShader: "#include <common>\n#include <begin_vertex>", fragmentShader: "#include <common>\n#include <map_fragment>" };
      // A minimal shader stub verifies composition without creating WebGL in Node.
      material.onBeforeCompile(shader as Parameters<typeof material.onBeforeCompile>[0], null!);
      expect(shader.fragmentShader).toContain("#include <map_fragment>");
      expect(shader.fragmentShader).toContain("treeFruitMask > 0.5");
      expect(shader.vertexShader).toContain("treeFruitMask = treeFruit;");
      expect(material.customProgramCacheKey()).toBe("tree-peach-lighting-v3");
      material.dispose();
   });

   it("includes pale fruit highlights in the geometry mask instead of leaving red patches", () => {
      const mask = TREE_MODELS.peach.geometry.getAttribute("treeFruit");
      let highlights = 0;
      data.fruitFaces.forEach((fruit, face) => {
         for (let corner = 0; corner < 3; corner++) expect(mask.getX(face * 3 + corner)).toBe(fruit);
         if (fruit && data.colors[face][0] <= data.colors[face][1] * 2.6) highlights++;
      });
      expect(highlights).toBeGreaterThan(0);
   });
});
