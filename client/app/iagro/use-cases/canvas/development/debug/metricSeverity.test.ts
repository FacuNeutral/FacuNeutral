import { describe, expect, it } from "vitest";
import { capacitySeverity, fpsSeverity, ramSeverity, FRAME_BUDGET_MS } from "./metricSeverity";

describe("live measurement alert colors", () => {
   it("uses four capacity bands and treats saturation as critical", () => {
      expect(capacitySeverity(49, 100)).toBe("normal");
      expect(capacitySeverity(50, 100)).toBe("normal");
      expect(capacitySeverity(50.01, 100)).toBe("warning");
      expect(capacitySeverity(69, 100)).toBe("warning");
      expect(capacitySeverity(70, 100)).toBe("high");
      expect(capacitySeverity(85, 100)).toBe("critical");
      expect(capacitySeverity(120, 100)).toBe("critical");
      expect(capacitySeverity(3600, 4096)).toBe("critical");
   });
   it("does not assign a capacity-based alert to unknown or invalid limits", () => {
      expect(capacitySeverity(100, null)).toBe("unknown");
      expect(capacitySeverity(100, 0)).toBe("unknown");
      expect(capacitySeverity(null, 100)).toBe("unknown");
      expect(capacitySeverity(NaN, 100)).toBe("unknown");
      expect(capacitySeverity(-1, 100)).toBe("unknown");
   });
   it("compares timing to the target frame budget and reverses the FPS direction", () => {
      expect(capacitySeverity(5, FRAME_BUDGET_MS)).toBe("normal");
      expect(capacitySeverity(18, FRAME_BUDGET_MS)).toBe("critical");
      expect(fpsSeverity(60)).toBe("normal");
      expect(fpsSeverity(50)).toBe("normal");
      expect(fpsSeverity(40.01)).toBe("normal");
      expect(fpsSeverity(40)).toBe("warning");
      expect(fpsSeverity(25.01)).toBe("warning");
      expect(fpsSeverity(25)).toBe("critical");
      expect(fpsSeverity(undefined)).toBe("unknown");
   });
   it("uses fixed decimal MB thresholds for page RAM", () => {
      expect(ramSeverity(349_999_999)).toBe("normal");
      expect(ramSeverity(350_000_000)).toBe("warning");
      expect(ramSeverity(499_999_999)).toBe("warning");
      expect(ramSeverity(500_000_000)).toBe("critical");
      for (const value of [null, undefined, NaN, Infinity, -1]) expect(ramSeverity(value)).toBe("unknown");
   });
});
