import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { CROP_GEOMETRIES, createLongLeafPlant, createRoundLeafPlant } from "./cropGeometry";

describe("low-poly crop models", () => {
   for (const variant of ["round-leaf", "long-leaf"] as const) {
      it(`${variant} has solid, finite, low-poly geometry rooted on the ground`, () => {
         const geometry = CROP_GEOMETRIES[variant];
         const positions = geometry.getAttribute("position");
         expect(positions.count / 3).toBeLessThan(1000);
         expect(geometry.boundingBox!.min.y).toBe(0);
         expect(geometry.boundingBox!.max.y).toBeGreaterThan(1);
         expect(geometry.getAttribute("color").count).toBe(positions.count);
         const a = new Vector3(), b = new Vector3(), c = new Vector3();
         let volume = 0;
         for (let i = 0; i < positions.count; i += 3) {
            a.fromBufferAttribute(positions, i);
            b.fromBufferAttribute(positions, i + 1);
            c.fromBufferAttribute(positions, i + 2);
            const area = b.clone().sub(a).cross(c.clone().sub(a)).length();
            expect(Number.isFinite(area) && area > 1e-9).toBe(true);
            volume += a.dot(b.clone().cross(c)) / 6;
         }
         expect(volume).toBeGreaterThan(0);
         // Every undirected edge belongs to exactly two faces: closed volumes.
         const edges = new Map<string, number>();
         const vertexKey = (index: number) => [positions.getX(index), positions.getY(index), positions.getZ(index)].join(",");
         for (let i = 0; i < positions.count; i += 3) {
            for (let j = 0; j < 3; j++) {
               const key = [vertexKey(i + j), vertexKey(i + (j + 1) % 3)].sort().join("|");
               edges.set(key, (edges.get(key) ?? 0) + 1);
            }
         }
         expect([...edges.values()].every((count) => count === 2)).toBe(true);
      });
   }

   it("creates independent Three.js roots while reusing foliage resources", () => {
      const first = createRoundLeafPlant();
      const second = createRoundLeafPlant();
      const long = createLongLeafPlant();
      expect(first).not.toBe(second);
      expect(first.children[0]).not.toBe(second.children[0]);
      expect(first.position.toArray()).toEqual([0, 0, 0]);
      expect(long.userData.variant).toBe("long-leaf");
      first.position.x = 3;
      expect(second.position.x).toBe(0);
   });
});
