//* @type Store
//* @context Canvas
//* @utility Texture quality (low or full) used by textured terrain tiles; saved in the project.

import { create } from "zustand";
import { getAppearanceSettings, updateAppearanceSettings } from "./appearanceSettings";

export const TEXTURE_QUALITIES = ["low", "full"] as const;
export type TextureQuality = typeof TEXTURE_QUALITIES[number];
export const TEXTURE_QUALITY_LABELS: Record<TextureQuality, string> = { low: "Baja (512 px)", full: "Completa (HD)" };

interface TerrainTextureQualityState {
   quality: TextureQuality;
   setQuality: (quality: TextureQuality) => void;
}

export const useTerrainTextureQuality = create<TerrainTextureQualityState>((set) => ({
   quality: getAppearanceSettings().quality,
   setQuality: (quality) => {
      set({ quality });
      updateAppearanceSettings({ quality });
   },
}));
