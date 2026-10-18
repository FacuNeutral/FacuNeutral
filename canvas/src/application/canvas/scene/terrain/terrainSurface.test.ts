import { describe, expect, it } from "vitest";
import type { Scenario, SceneObject } from "../../data/scenarioSchema";
import { objectTerrainSupport } from "./terrainSurface";

const fence = (variant: SceneObject["variant"], rotation: SceneObject["rotation"] = 0): SceneObject => ({
   id: "border-fence", object: "enclosure", variant, position: rotation === 0 ? [0, 0, 0.75] : [0.75, 0, 0],
   rotation, size: 1, free: false,
});
const scene = (rotation = 0): Scenario => ({
   id: "testing", name: "Raised lawn beside a stone path", hour: 12, ground: "stone", tiles: 8,
   terrainCells: Object.fromEntries([-2, -1, 0, 1, 2].map(i => [rotation === 0 ? `${i},1` : `1,${i}`, { type: "grass", height: 0.5 }])),
   objects: [],
});

describe("enclosure terrain support", () => {
   it.each([0, 90] as const)("grounds metal fences on the lower path beside raised grass at %i degrees", rotation => {
      const support = objectTerrainSupport(scene(rotation), fence("metal-fence", rotation));
      expect(support.height).toBe(0);
      expect(support.present).toBe(true);
      expect(support.supportsObjects).toBe(true);
   });

   it("preserves the higher footprint support for wooden fences", () => {
      expect(objectTerrainSupport(scene(), fence("fence")).height).toBe(0.5);
   });
});
