import { describe, expect, it } from "vitest";
import type { Scenario, SceneObject } from "../../data/scenarioSchema";
import { databaseSchema } from "../../data/scenarioSchema";
import saved from "../../data/scenarios.json";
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

   it.each(["fence", "fence-corner", "gate"] as const)("grounds %s on the garden floor beside raised lawn", variant => {
      for (const rotation of [0, 90] as const) {
         expect(objectTerrainSupport(scene(rotation), fence(variant, rotation)).height).toBe(0);
      }
   });

   it("preserves the higher footprint support for solid walls", () => {
      expect(objectTerrainSupport(scene(), fence("wall")).height).toBe(0.5);
   });

   it("keeps the saved garden's end fences level with both long sides", () => {
      const garden = databaseSchema.parse(saved).scenarios.find(s => s.id === "main-3")!;
      garden.undulation = { enabled: false, intensity: 0, seed: 1 };
      const boundary = garden.objects.filter(o => o.object === "enclosure" && o.position[0] >= -2.25
         && o.position[0] <= 9.75 && o.position[2] >= 5.25 && o.position[2] <= 8.25);
      expect(boundary).toHaveLength(10);
      for (const segment of boundary) {
         expect(objectTerrainSupport(garden, segment).height, segment.id).toBe(0);
      }
   });

   it("keeps both saved pen end fences level with the adjacent spans and gate", () => {
      const pen = databaseSchema.parse(saved).scenarios.find(s => s.id === "main-3")!;
      pen.undulation = { enabled: false, intensity: 0, seed: 1 };
      const divider = pen.objects.filter(o => o.object === "enclosure" && o.position[0] === -8.25);
      expect(divider).toHaveLength(5);
      for (const segment of divider) {
         expect(segment.position[1] + objectTerrainSupport(pen, segment).height, segment.id).toBe(0);
      }
   });
});
