import { describe, expect, it } from "vitest";
import { optimizationSchema } from "../data/scenarioSchema";
import { DEFAULT_OPTIMIZATION, OPTIMIZATION_MODES, optimizationPolicy } from "./optimization";

describe("manual scenario optimization policy", () => {
   it("defines the four requested modes with fixed DPR and rendering policies", () => {
      expect(OPTIMIZATION_MODES.map(({ id, dpr, reduced, outlines }) => ({ id, dpr, reduced, outlines }))).toEqual([
         { id: "default", dpr: 1.25, reduced: false, outlines: false },
         { id: "full-view", dpr: 1, reduced: false, outlines: false },
         { id: "optimized", dpr: 1.25, reduced: true, outlines: true },
         { id: "full-zoom", dpr: 1.5, reduced: true, outlines: false },
      ]);
   });
   it("uses default mode for unconfigured and legacy optimization settings", () => {
      expect(optimizationSchema.parse({})).toEqual(DEFAULT_OPTIMIZATION);
      const migrated = optimizationSchema.parse({ enabled: true, automaticDpr: true, startZoom: 52, endZoom: 130, dpr: [1, 1.25, 1.5], lineColor: "#aa33ee" });
      expect(migrated).toEqual({ ...DEFAULT_OPTIMIZATION, lineColor: "#aa33ee" });
      expect(optimizationPolicy(migrated.mode).reduced).toBe(false);
   });
   it("round-trips the selected mode and outline controls", () => {
      const settings = { ...DEFAULT_OPTIMIZATION, mode: "optimized", lineWidth: 4, protectedBounds: { minX: -2, maxX: 5, minZ: -4, maxZ: 8 } };
      expect(optimizationSchema.parse(JSON.parse(JSON.stringify(settings)))).toEqual(settings);
   });
   it("rejects unknown modes, invalid bounds and unsupported line widths", () => {
      expect(optimizationSchema.safeParse({ mode: "automatic" }).success).toBe(false);
      expect(optimizationSchema.safeParse({ lineWidth: 0 }).success).toBe(false);
      expect(optimizationSchema.safeParse({ protectedBounds: { minX: 5, maxX: -5, minZ: 0, maxZ: 1 } }).success).toBe(false);
   });
});
