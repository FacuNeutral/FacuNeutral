//* @type Store
//* @context Canvas
//* @utility Texture quality (low or full) used by textured terrain tiles; remembered in localStorage.

import { create } from "zustand";

export const TEXTURE_QUALITIES = ["low", "full"] as const;
export type TextureQuality = typeof TEXTURE_QUALITIES[number];
export const TEXTURE_QUALITY_LABELS: Record<TextureQuality, string> = { low: "Baja (512 px)", full: "Completa (HD)" };

const KEY = "poultry-track:terrain-texture-quality";

function initial(): TextureQuality {
   try {
      const stored = localStorage.getItem(KEY);
      if (stored === "low" || stored === "full") return stored;
   } catch { /* storage unavailable */ }
   return "full";
}

interface TerrainTextureQualityState {
   quality: TextureQuality;
   setQuality: (quality: TextureQuality) => void;
}

export const useTerrainTextureQuality = create<TerrainTextureQualityState>((set) => ({
   quality: initial(),
   setQuality: (quality) => {
      set({ quality });
      try { localStorage.setItem(KEY, quality); } catch { /* storage unavailable */ }
   },
}));
