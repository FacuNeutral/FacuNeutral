//* @type Helper
//* @context Canvas
//* @utility Maps the single "Intensidad" value to balanced post-processing parameters.

/** Effect parameters for an intensity in [0, 1], kept proportional so the look stays balanced. */
export function sceneEffectLevels(intensity: number) {
   const i = Math.min(1, Math.max(0, intensity));
   return {
      ao: { intensity: 0.6 + 2.6 * i, radius: 0.9 + 0.8 * i },
      bloom: { intensity: 0.12 + 0.55 * i, threshold: 0.9 - 0.12 * i },
      vignette: { darkness: 0.12 + 0.38 * i, offset: 0.32 },
      grade: i,
   };
}
