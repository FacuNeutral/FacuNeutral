import { describe, expect, it } from "vitest";
import { Color } from "three";
import { lightingProfiles, resolveLighting } from "./timeOfDay";
import { scenarioSchema } from "../../data/scenarioSchema";
import { createScenarioDatabase } from "../../data/createScenarioDatabase";

function fixture() {
   const profiles = lightingProfiles();
   profiles.day = { hour: 12, ambient: 1, sun: 0, color: "#ff0000", lanternIntensity: 0 };
   profiles.sunset = { hour: 18, ambient: 1.5, sun: 2, color: "#0000ff", lanternIntensity: 2 };
   return { ambient: 1, sun: 1, color: "#ffffff", shadows: false, profiles };
}

describe("hourly lighting profiles", () => {
   it("interpolates the requested noon-to-evening example and sunlight color", () => {
      const settings = fixture();
      const result = resolveLighting(15, settings);
      expect(result.ambient).toBe(1.25);
      expect(result.sun).toBe(1);
      expect(result.lanternIntensity).toBe(1);
      expect(result.color).toBe(`#${new Color("#ff0000").lerp(new Color("#0000ff"), 0.5).getHexString()}`);
      expect(result.shadows).toBe(false);
      expect(resolveLighting(13.5, settings).ambient).toBe(1.125);
   });

   it("uses exact anchors, wraps at midnight, and supports reordered hours", () => {
      const settings = fixture();
      settings.profiles.night = { ...settings.profiles.night, hour: 22, ambient: 0 };
      settings.profiles.morning = { ...settings.profiles.morning, hour: 6, ambient: 2 };
      expect(resolveLighting(12, settings).ambient).toBe(1);
      expect(resolveLighting(18, settings).ambient).toBe(1.5);
      expect(resolveLighting(2, settings).ambient).toBe(1);
      expect(resolveLighting(24, settings)).toEqual(resolveLighting(0, settings));
      settings.profiles.day.hour = 3;
      expect(resolveLighting(3, settings).ambient).toBe(1);
   });

   it("interpolates and preserves the grass filter intensity in profiles", () => {
      const settings = fixture();
      settings.profiles.day.grassHueIntensity = 0;
      settings.profiles.sunset.grassHueIntensity = 0.8;
      settings.profiles.day.cropGrassTintInfluence = 0;
      settings.profiles.sunset.cropGrassTintInfluence = 0.8;
      const scene = { ...createScenarioDatabase().scenarios[0], lighting: settings };
      const saved = scenarioSchema.parse(JSON.parse(JSON.stringify(scene)));
      expect(resolveLighting(12, saved.lighting).grassHueIntensity).toBe(0);
      expect(resolveLighting(15, saved.lighting).grassHueIntensity).toBeCloseTo(0.4);
      expect(resolveLighting(18, saved.lighting).grassHueIntensity).toBe(0.8);
      expect(resolveLighting(12, saved.lighting).cropGrassTintInfluence).toBe(0);
      expect(resolveLighting(15, saved.lighting).cropGrassTintInfluence).toBeCloseTo(0.4);
      expect(resolveLighting(18, saved.lighting).cropGrassTintInfluence).toBe(0.8);
   });

   it("retains legacy settings at noon and supplies independent defaults", () => {
      const settings = { ambient: 0, sun: 2, color: "#123456", shadows: false, lanternIntensity: 0 };
      expect(resolveLighting(12, settings)).toEqual({ ...settings, grassHue: 0, grassHueIntensity: 1, cropGrassTintInfluence: 0.1 });
      expect(resolveLighting(22, settings).color).toBe("#7b3aff");
      expect(resolveLighting(22, settings).lanternIntensity).toBe(0);
      expect(Number.isFinite(resolveLighting(0).ambient)).toBe(true);
   });

   it("persists profiles through scenario validation and rejects colliding hours", () => {
      const scene = { ...createScenarioDatabase().scenarios[0], lighting: fixture() };
      const saved = scenarioSchema.parse(JSON.parse(JSON.stringify(scene)));
      expect(saved.lighting?.profiles).toEqual(scene.lighting.profiles);
      expect(resolveLighting(15, saved.lighting).ambient).toBe(1.25);
      scene.lighting.profiles.sunset.hour = 12;
      expect(scenarioSchema.safeParse(scene).success).toBe(false);
   });
});
