import { describe, expect, it } from "vitest";
import { vegetationStrength, windIntensity } from "./vegetationMotion";

describe("vegetation wind intensity", () => {
   it("keeps the baseline unchanged and matches it at minimum wind", () => {
      expect(vegetationStrength()).toBe(0.32);
      expect(vegetationStrength("static", 4)).toBe(0.32);
      expect(vegetationStrength("strong-wind", 1)).toBe(vegetationStrength("static"));
   });

   it("scales amplitude continuously to four times the baseline", () => {
      expect(vegetationStrength("strong-wind", 2.5)).toBeCloseTo(vegetationStrength("static") * 2.5);
      expect(vegetationStrength("strong-wind")).toBe(vegetationStrength("static") * 4);
   });

   it("limits invalid or out-of-range values to the supported interval", () => {
      expect(windIntensity(-1)).toBe(1);
      expect(windIntensity(7)).toBe(4);
      expect(windIntensity(NaN)).toBe(4);
   });
});
