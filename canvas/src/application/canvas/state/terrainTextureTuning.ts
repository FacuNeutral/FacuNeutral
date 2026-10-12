//* @type Store
//* @context Canvas
//* @utility Hue shift and brightness of the terrain textures, one setting per texture group (grass for now). Values live in shared shader uniforms, so changing them never rebuilds materials. Remembered in localStorage.

import type { Material, WebGLProgramParametersWithUniforms } from "three";
import { create } from "zustand";

export const TEXTURE_GROUPS = ["grass"] as const;
export type TextureGroup = typeof TEXTURE_GROUPS[number];
export const TEXTURE_GROUP_LABELS: Record<TextureGroup, string> = { grass: "Pasto (todas sus variantes)" };

export interface TextureTuning {
   /** Hue rotation in degrees, -180 to 180. */
   hue: number;
   /** Brightness multiplier: dark gray at the minimum, light gray at the maximum. */
   brightness: number;
}

export const HUE_RANGE = 180;
export const BRIGHTNESS_RANGE = [0.5, 1.5] as const;
export const DEFAULT_TUNING: TextureTuning = { hue: 0, brightness: 1 };

const KEY = "poultry-track:terrain-texture-tuning";

function initial(): Record<TextureGroup, TextureTuning> {
   const result = Object.fromEntries(TEXTURE_GROUPS.map((group) => [group, { ...DEFAULT_TUNING }])) as Record<TextureGroup, TextureTuning>;
   try {
      const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}");
      for (const group of TEXTURE_GROUPS) {
         const { hue, brightness } = stored[group] ?? {};
         if (typeof hue === "number") result[group].hue = Math.max(-HUE_RANGE, Math.min(HUE_RANGE, hue));
         if (typeof brightness === "number") result[group].brightness = Math.max(BRIGHTNESS_RANGE[0], Math.min(BRIGHTNESS_RANGE[1], brightness));
      }
   } catch { /* storage unavailable or corrupted */ }
   return result;
}

const uniforms = Object.fromEntries(TEXTURE_GROUPS.map((group) => [group, { hue: { value: 0 }, brightness: { value: 1 } }])) as
   Record<TextureGroup, { hue: { value: number }; brightness: { value: number } }>;

function sync(tunings: Record<TextureGroup, TextureTuning>) {
   for (const group of TEXTURE_GROUPS) {
      uniforms[group].hue.value = tunings[group].hue * Math.PI / 180;
      uniforms[group].brightness.value = tunings[group].brightness;
   }
}

interface TextureTuningState {
   tunings: Record<TextureGroup, TextureTuning>;
   setTuning: (group: TextureGroup, patch: Partial<TextureTuning>) => void;
}

export const useTerrainTextureTuning = create<TextureTuningState>((set, get) => {
   const tunings = initial();
   sync(tunings);
   return {
      tunings,
      setTuning: (group, patch) => {
         const next = { ...get().tunings, [group]: { ...get().tunings[group], ...patch } };
         sync(next);
         set({ tunings: next });
         try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
      },
   };
});

const FRAGMENT = `
   {
      float tuneCos = cos(textureHue), tuneSin = sin(textureHue);
      vec3 tuneAxis = vec3(0.57735);
      diffuseColor.rgb = diffuseColor.rgb * tuneCos + cross(tuneAxis, diffuseColor.rgb) * tuneSin + tuneAxis * dot(tuneAxis, diffuseColor.rgb) * (1.0 - tuneCos);
      diffuseColor.rgb = clamp(diffuseColor.rgb, 0.0, 1.0) * textureBrightness;
   }
`;

/** Makes a textured material follow the hue and brightness of its texture group; keeps any shader patch it already had. */
export function tuneTerrainMaterial<T extends Material>(material: T, group: TextureGroup) {
   const previous = material.onBeforeCompile;
   const previousKey = material.customProgramCacheKey;
   material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms, renderer) => {
      previous.call(material, shader, renderer);
      shader.uniforms.textureHue = uniforms[group].hue;
      shader.uniforms.textureBrightness = uniforms[group].brightness;
      shader.fragmentShader = "uniform float textureHue;\nuniform float textureBrightness;\n" + shader.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>${FRAGMENT}`);
   };
   material.customProgramCacheKey = () => `${previousKey.call(material)}|texture-tuning`;
   return material;
}
