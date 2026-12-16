import { describe, expect, it } from "vitest";
import { DEFAULT_LOADING, loadingObjectBatches, loadingProgress, loadingSettingsSchema } from "./loadingPolicy";
import type { SceneObject } from "../data/scenarioSchema";

describe("progressive loading policy", () => {
   it("keeps a bounded global point budget and preserves explicit opt-outs and zero timing", () => {
      expect(DEFAULT_LOADING.targetSeconds).toBe(10);
      expect(loadingSettingsSchema.parse({ enabled: false, points: false, maxPoints: 0, targetSeconds: 0 })).toMatchObject({ enabled: false, points: false, maxPoints: 0, targetSeconds: 0 });
      for (const maxPoints of [-1, 10001, 3.5, Infinity]) expect(loadingSettingsSchema.safeParse({ maxPoints }).success).toBe(false);
      expect(loadingSettingsSchema.safeParse({ color: "red" }).success).toBe(false);
      expect(loadingSettingsSchema.parse({ cardOpacity: 0 }).cardOpacity).toBe(0);
      expect(loadingSettingsSchema.parse({ cardOpacity: 1 }).cardOpacity).toBe(1);
      for (const cardOpacity of [-0.1, 1.1, Infinity]) expect(loadingSettingsSchema.safeParse({ cardOpacity }).success).toBe(false);
   });
   it("preserves all instances and batches animated clones without breaking static instancing", () => {
      const objects: SceneObject[] = Array.from({ length: 11 }, (_, i) => ({ id: `hen-${i}`, object: "chicken", position: [i, 0, 0], rotation: 0, size: 1, free: false }));
      objects.push(...Array.from({ length: 20 }, (_, i): SceneObject => ({ id: `fence-${i}`, object: "enclosure", variant: "fence", position: [i, 0, 0], rotation: 0, size: 1, free: false })));
      const batches = loadingObjectBatches(objects);
      expect(batches.filter(batch => batch.stage === "entities").map(batch => batch.objects.length)).toEqual([4, 4, 3]);
      expect(batches.filter(batch => batch.stage === "structures").map(batch => batch.objects.length)).toEqual([20]);
      expect(batches.flatMap(batch => batch.objects).map(object => object.id).sort()).toEqual(objects.map(object => object.id).sort());
      expect(new Set(batches.map(batch => batch.id)).size).toBe(batches.length);
   });
   it("reserves 100 percent for completed parts, independent of the target duration", () => {
      expect(loadingProgress(0, 5)).toBe(0);
      expect(loadingProgress(2, 5, .5)).toBe(50);
      expect(loadingProgress(4, 5, 999)).toBeLessThan(100);
      expect(loadingProgress(5, 5)).toBe(100);
   });
});
