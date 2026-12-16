import { describe, expect, it } from "vitest";
import { BoxGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { geometryGroundHeight } from "./groundSupport";
import { tileHeight } from "../scene/terrain/terrainHeight";

describe("ground support", () => {
   it("ignores high terrain beneath overhanging foliage when placing a narrow trunk", () => {
      const trunk = new BoxGeometry(0.2, 1, 0.2).toNonIndexed(); trunk.translate(0, 0.5, 0);
      const canopy = new BoxGeometry(12, 1, 12).toNonIndexed(); canopy.translate(0, 1.5, 0);
      const geometry = mergeGeometries([trunk, canopy])!;
      geometry.computeBoundingBox();
      expect(geometryGroundHeight(geometry, 0, 0, 3, "mountains", 1)).toBe(0);
      expect(geometryGroundHeight(geometry, 6, 0, 1, "mountains", 1)).toBe(tileHeight("mountains", 4, 0, 1));
   });
});
