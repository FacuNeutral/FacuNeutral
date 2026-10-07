import { describe, expect, it } from "vitest";
import { gustAt, windDirection, windProfile, windSpeedAt, windTravel } from "./wind";

describe("wind", () => {
   it("keeps gusts bounded and speed positive at every slider value", () => {
      for (const wind of [0, 0.35, 1]) for (let t = 0; t < 200; t += 0.37) {
         expect(Math.abs(gustAt(t))).toBeLessThanOrEqual(1);
         expect(windSpeedAt(t, wind)).toBeGreaterThan(0);
      }
   });

   it("integrates speed exactly so travel always moves forward", () => {
      const wind = 0.6, dt = 0.001;
      for (const t of [0.5, 12, 87.3]) {
         const numeric = (windTravel(t + dt, wind) - windTravel(t - dt, wind)) / (2 * dt);
         expect(numeric).toBeCloseTo(windSpeedAt(t, wind), 3);
      }
      expect(windTravel(0, wind)).toBeCloseTo(0, 10);
   });

   it("gets faster and gustier with the slider", () => {
      expect(windProfile(1).speed).toBeGreaterThan(windProfile(0).speed);
      expect(windProfile(1).gust).toBeGreaterThan(windProfile(0).gust);
      expect(windProfile(5)).toEqual(windProfile(1));
   });

   it("returns a normalized, deterministic direction per seed", () => {
      for (const seed of [1, 2, 99999]) {
         const [x, z] = windDirection(seed);
         expect(Math.hypot(x, z)).toBeCloseTo(1, 6);
         expect(windDirection(seed)).toEqual([x, z]);
         expect(x).toBeGreaterThan(0.6);
      }
   });
});
