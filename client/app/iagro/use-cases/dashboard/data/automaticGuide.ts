import { create } from "zustand";

const preferenceKey = "poultry-track:automatic-guide";

function readPreference() {
   try { return localStorage.getItem(preferenceKey) !== "off"; }
   catch { return true; }
}

export const useAutomaticGuide = create<{ enabled: boolean; toggle: () => void }>(set => ({
   enabled: readPreference(),
   toggle: () => set(state => {
      const enabled = !state.enabled;
      try { localStorage.setItem(preferenceKey, enabled ? "on" : "off"); } catch { /* Preferences are optional. */ }
      return { enabled };
   }),
}));
