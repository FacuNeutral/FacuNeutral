import { create } from "zustand";

export type SceneLoadMode = "full" | "functional" | "off";
export type EffectsMode = "full" | "performance";
const STORAGE_KEY = "poultry-track:quick-render";
const production = import.meta.env?.VITE_PRODUCTION?.toLowerCase() === "true";

function initialSettings(): { sceneMode: SceneLoadMode; effectsMode: EffectsMode; sceneOverride: boolean } {
   let sceneMode: SceneLoadMode = "full", effectsMode: EffectsMode = "full";
   let sceneOverride = false;
   if (production || typeof window === "undefined") return { sceneMode, effectsMode, sceneOverride };
   try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
      if (["full", "functional", "off"].includes(saved.sceneMode)) sceneMode = saved.sceneMode;
      sceneOverride = saved.sceneOverride === true;
      if (saved.effectsMode === "performance") effectsMode = "performance";
   } catch { /* Private browsing may deny storage. */ }
   const requested = new URLSearchParams(window.location.search).get("renderMode");
   if (requested === "off" || requested === "functional" || requested === "full") { sceneMode = requested; sceneOverride = true; }
   const effects = new URLSearchParams(window.location.search).get("effectsMode");
   if (effects === "full" || effects === "performance") effectsMode = effects;
   return { sceneMode, effectsMode, sceneOverride };
}

export const useQuickRenderSettings = create<{
   sceneMode: SceneLoadMode;
   effectsMode: EffectsMode;
   sceneOverride: boolean;
   setSceneMode: (mode: SceneLoadMode) => void;
   setEffectsMode: (mode: EffectsMode) => void;
}>(set => ({
   ...initialSettings(),
   setSceneMode: sceneMode => {
      // Keep explicit test URLs consistent with subsequent manual choices.
      const url = new URL(window.location.href);
      if (url.searchParams.has("renderMode")) {
         url.searchParams.set("renderMode", sceneMode);
         window.history.replaceState(window.history.state, "", url);
      }
      set({ sceneMode, sceneOverride: true });
   },
   setEffectsMode: effectsMode => {
      const url = new URL(window.location.href);
      if (url.searchParams.has("effectsMode")) {
         url.searchParams.set("effectsMode", effectsMode);
         window.history.replaceState(window.history.state, "", url);
      }
      set({ effectsMode });
   },
}));

useQuickRenderSettings.subscribe(({ sceneMode, effectsMode, sceneOverride }) => {
   if (production) return;
   try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ sceneMode, effectsMode, sceneOverride })); }
   catch { /* The current session still works without persistence. */ }
});

export interface QuickRenderControlApi {
   getState: () => { sceneMode: SceneLoadMode; effectsMode: EffectsMode; sceneOverride: boolean };
   set: (settings: { sceneMode?: SceneLoadMode; effectsMode?: EffectsMode }) => ReturnType<QuickRenderControlApi["getState"]>;
}

declare global { interface Window { __canvasControls?: QuickRenderControlApi } }

/** Available to browser automation as soon as the bootstrap controls are imported. */
if (!production && typeof window !== "undefined") {
   const getState = () => {
      const { sceneMode, effectsMode, sceneOverride } = useQuickRenderSettings.getState();
      return { sceneMode, effectsMode, sceneOverride };
   };
   window.__canvasControls = {
      getState,
      set: settings => {
         if (!settings || typeof settings !== "object" || Object.keys(settings).some(key => key !== "sceneMode" && key !== "effectsMode")) throw new Error("Unknown canvas control settings.");
         if (settings.sceneMode !== undefined && !["full", "functional", "off"].includes(settings.sceneMode)) throw new Error("Unknown scene mode.");
         if (settings.effectsMode !== undefined && !["full", "performance"].includes(settings.effectsMode)) throw new Error("Unknown effects mode.");
         if (settings.sceneMode !== undefined) useQuickRenderSettings.getState().setSceneMode(settings.sceneMode);
         if (settings.effectsMode !== undefined) useQuickRenderSettings.getState().setEffectsMode(settings.effectsMode);
         return getState();
      },
   };
}
