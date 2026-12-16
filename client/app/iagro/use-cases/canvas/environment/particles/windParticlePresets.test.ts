import { describe, expect, it } from "vitest";
import { createWindParticleAttributes, MAX_WIND_PARTICLES, WIND_PARTICLE_KINDS, WIND_PARTICLE_PRESETS, windParticleCount } from "./windParticlePresets";
import { sceneEffectLevels } from "../effects/sceneEffectLevels";
import { scenarioSchema } from "../../data/scenarioSchema";
import { DEFAULT_ATMOSPHERE, resolveAtmosphere } from "../atmosphere";

describe("wind particles", () => {
   it("defines a natural mix whose shares add up to 1", () => {
      const total = WIND_PARTICLE_KINDS.reduce((sum, kind) => sum + WIND_PARTICLE_PRESETS[kind].share, 0);
      expect(total).toBeCloseTo(1, 6);
   });

   it("keeps the mix in any visible prefix", () => {
      const { kinds } = createWindParticleAttributes(MAX_WIND_PARTICLES, 3);
      const prefix = kinds.slice(0, 600);
      for (const kind of WIND_PARTICLE_KINDS) {
         const share = prefix.filter((k) => k === kind).length / prefix.length;
         expect(Math.abs(share - WIND_PARTICLE_PRESETS[kind].share)).toBeLessThan(0.06);
      }
   });

   it("creates deterministic attributes within the preset ranges", () => {
      const a = createWindParticleAttributes(200, 5), b = createWindParticleAttributes(200, 5);
      expect(a.shape).toEqual(b.shape);
      a.kinds.forEach((kind, i) => {
         const preset = WIND_PARTICLE_PRESETS[kind];
         const [x, z, height] = a.seed.subarray(i * 4, i * 4 + 3);
         const [, width, , opacity] = a.shape.subarray(i * 4, i * 4 + 4);
         expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThan(1); expect(z).toBeLessThan(1);
         expect(height).toBeGreaterThanOrEqual(preset.height[0]); expect(height).toBeLessThanOrEqual(preset.height[1]);
         expect(width).toBeGreaterThanOrEqual(preset.width[0]); expect(width).toBeLessThanOrEqual(preset.width[1]);
         expect(opacity).toBeGreaterThanOrEqual(preset.opacity[0]); expect(opacity).toBeLessThanOrEqual(preset.opacity[1]);
         expect(Math.hypot(...a.axis.subarray(i * 3, i * 3 + 3))).toBeCloseTo(1, 5);
      });
   });

   it("scales the count with amount and area up to the instance cap", () => {
      expect(windParticleCount(0, 900)).toBe(0);
      expect(windParticleCount(0.5, 900)).toBeLessThan(windParticleCount(1, 900));
      expect(windParticleCount(1, 1e6)).toBe(MAX_WIND_PARTICLES);
   });
});

describe("atmosphere settings", () => {
   it("scales every effect together with the intensity", () => {
      const low = sceneEffectLevels(0.1), high = sceneEffectLevels(0.9);
      expect(high.ao.intensity).toBeGreaterThan(low.ao.intensity);
      expect(high.bloom.intensity).toBeGreaterThan(low.bloom.intensity);
      expect(high.vignette.darkness).toBeGreaterThan(low.vignette.darkness);
      expect(sceneEffectLevels(3)).toEqual(sceneEffectLevels(1));
   });

   it("validates and keeps scenario atmosphere, defaulting when absent", () => {
      const base = { id: "testing", name: "Test", hour: 12, ground: "grass", tiles: 8, objects: [] };
      const atmosphere = { effects: { enabled: false, intensity: 0.3 }, particles: { enabled: true, amount: 0.8, wind: 0.9 } };
      expect(scenarioSchema.parse({ ...base, atmosphere }).atmosphere).toEqual(atmosphere);
      expect(scenarioSchema.safeParse({ ...base, atmosphere: { ...atmosphere, particles: { ...atmosphere.particles, wind: 2 } } }).success).toBe(false);
      expect(resolveAtmosphere(scenarioSchema.parse(base).atmosphere)).toEqual(DEFAULT_ATMOSPHERE);
   });
});
