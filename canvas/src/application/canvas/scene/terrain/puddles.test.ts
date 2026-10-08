import { describe, expect, it } from "vitest";
import seed from "../../data/scenarios.json";
import { databaseSchema } from "../../data/scenarioSchema";
import { footprint } from "../config/editorPlacement";
import { canPlacePuddle, generatePuddles } from "./puddles";

const scenarios = databaseSchema.parse(seed).scenarios;

describe("puddles", () => {
   it("are deterministic and never fall inside a building footprint", () => {
      for (const scene of scenarios) {
         const puddles = generatePuddles(scene);
         expect(generatePuddles(scene)).toEqual(puddles);
         for (const p of puddles) for (const o of scene.objects.filter((o) => o.object === "house" || o.object === "enclosure")) {
            const f = footprint(o);
            const inside = p.x > o.position[0] + f.minX && p.x < o.position[0] + f.maxX && p.z > o.position[2] + f.minZ && p.z < o.position[2] + f.maxZ;
            expect(inside).toBe(false);
         }
      }
   });
   it("reject spots inside a house", () => {
      const scene = scenarios.find((s) => s.objects.some((o) => o.object === "house"))!;
      const house = scene.objects.find((o) => o.object === "house")!;
      expect(canPlacePuddle(scene, house.position[0], house.position[2], 0.3)).toBe(false);
   });
});
