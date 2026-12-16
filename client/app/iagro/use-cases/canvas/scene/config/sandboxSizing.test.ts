import { describe, expect, it } from "vitest";
import { createSandboxScenario } from "./sandboxScenarios";
import { changeSandboxObject, changeSandboxVariant } from "./sandboxVariants";
import { sandboxDimensions, sandboxScale } from "./sandboxSizing";
import { sandboxLayout } from "./sandboxLayout";
import { TILE_SIZE } from "../terrain/terrain.types";
import { tileHeight } from "../terrain/terrainHeight";

describe("sandbox physical dimensions and grounding", () => {
   it("starts with consistent physical proportions and resets size when switching species", () => {
      const slot = createSandboxScenario("houses").slots[0];
      expect(sandboxDimensions(slot).height).toBeGreaterThan(4);
      expect(sandboxDimensions(changeSandboxObject(slot, "farmer")).height).toBe(1.7);
      expect(sandboxDimensions(changeSandboxObject(slot, "chicken")).height).toBe(0.45);
      expect(changeSandboxObject({ ...slot, size: 2 }, "nesting-box").size).toBe(1);
      expect(changeSandboxVariant({ ...slot, size: 2 }, "brick-terracotta").size).toBe(2);
      expect(sandboxScale({ ...slot, size: 2 })).toBeCloseTo(sandboxScale(slot) * 2);
   });

   it("keeps enlarged houses separated, over visible terrain and supported by its highest tile", () => {
      const state = createSandboxScenario("houses");
      state.slots.forEach((slot) => { slot.size = 3; });
      state.relief = "mountains";
      const { positions, tiles } = sandboxLayout(state);
      const first = sandboxDimensions(state.slots[0]);
      expect(Math.abs(positions[1][0] - positions[0][0])).toBeGreaterThan(first.width * 3);
      expect(tiles).toBeGreaterThan(state.tiles);
      positions.forEach(([x, y, z], i) => {
         expect(Math.abs(x) + first.width * 1.5).toBeLessThan(tiles * TILE_SIZE / 2);
         const half = sandboxDimensions(state.slots[i]).width * 1.5;
         const heights: number[] = [];
         for (let ix = Math.floor((x - half + TILE_SIZE / 2) / TILE_SIZE); ix <= Math.ceil((x + half - TILE_SIZE / 2) / TILE_SIZE); ix++) {
            for (let iz = Math.floor((z - first.depth * 1.5 + TILE_SIZE / 2) / TILE_SIZE); iz <= Math.ceil((z + first.depth * 1.5 - TILE_SIZE / 2) / TILE_SIZE); iz++) heights.push(tileHeight(state.relief, ix, iz, state.seed));
         }
         expect(y).toBe(Math.max(...heights));
      });
   });
});
