import { describe, expect, it } from "vitest";
import { animatedSupplyLevel, clampSupplyLevel, SUPPLY_TANK_SCALE, SUPPLY_REFERENCE_SCALE, SUPPLY_CONTAINER_SCALE, SUPPLY_PIPE_RADIUS, SUPPLY_WORLD_DIMENSIONS } from "./SupplySystem.types";
import { CONTAINER_MODEL, TANK_MODEL, VISOR_MATERIAL } from "./supplyGeometry";
import { createSandboxScenario } from "../../../scene/config/sandboxScenarios";
import { changeSandboxObject } from "../../../scene/config/sandboxVariants";
import { sandboxLayout } from "../../../scene/config/sandboxLayout";

describe("supply content and sandbox integration", () => {
   it("reaches both endpoints, loops continuously and clamps invalid readings", () => {
      expect(animatedSupplyLevel(0, "fill", 1.5)).toBe(0.5);
      expect(animatedSupplyLevel(0, "fill", 3)).toBe(1);
      expect(animatedSupplyLevel(0.7, "drain", 6)).toBe(0);
      expect(animatedSupplyLevel(0, "cycle", 0)).toBe(0);
      expect(animatedSupplyLevel(0, "cycle", 1.5)).toBe(0.5);
      expect(animatedSupplyLevel(0, "cycle", 3)).toBe(1);
      expect(animatedSupplyLevel(0, "cycle", 6)).toBe(0.5);
      expect(animatedSupplyLevel(0, "cycle", 9)).toBe(0);
      expect(animatedSupplyLevel(0.25, "manual", 90)).toBe(0.25);
      for (const value of [-3, 2, NaN, Infinity]) expect(clampSupplyLevel(value)).toBeGreaterThanOrEqual(0);
      expect(clampSupplyLevel(2)).toBe(1);
   });
   it("keeps each static part grounded, named and non-degenerate", () => {
      for (const model of [TANK_MODEL, CONTAINER_MODEL]) {
         expect(model.geometry.boundingBox!.min.y).toBeCloseTo(0, 6);
         expect(model.geometry.userData.parts.length).toBeGreaterThan(20);
         expect(model.geometry.getAttribute("position").count / 3).toBeLessThan(6000);
         expect(Array.from(model.geometry.getAttribute("position").array).every(Number.isFinite)).toBe(true);
      }
      expect(VISOR_MATERIAL.transparent).toBe(true);
      expect(VISOR_MATERIAL.depthWrite).toBe(false);
   });
   it("places both variants without overlap and resets levels when changing objects", () => {
      const state = createSandboxScenario("supply-systems");
      expect(state.slots.map(slot => slot.variant)).toEqual(["water", "corn"]);
      const layout = sandboxLayout(state);
      expect(Math.abs(layout.positions[0][0] - layout.positions[1][0])).toBeGreaterThan(SUPPLY_WORLD_DIMENSIONS.width);
      state.slots[0].tankLevel = 0;
      expect(state.slots[1].tankLevel).toBe(0.7);
      const slot = changeSandboxObject(state.slots[0], "supply-system");
      expect(slot.animation).toBe("manual");
      expect(slot.tankLevel).toBe(0.7);
      expect(slot.containerLevel).toBe(0.7);
   });
   it("preserves chicken-height trough walls and the reference pipe gauge while growing the tank", () => {
      expect(SUPPLY_TANK_SCALE / SUPPLY_REFERENCE_SCALE).toBeCloseTo(1.5);
      expect(SUPPLY_CONTAINER_SCALE[1]).toBe(SUPPLY_REFERENCE_SCALE);
      expect(SUPPLY_CONTAINER_SCALE[0]).toBeGreaterThan(SUPPLY_REFERENCE_SCALE);
      expect(SUPPLY_CONTAINER_SCALE[2]).toBeGreaterThan(SUPPLY_REFERENCE_SCALE);
      expect(SUPPLY_PIPE_RADIUS).toBeCloseTo(0.02975);
   });
});
