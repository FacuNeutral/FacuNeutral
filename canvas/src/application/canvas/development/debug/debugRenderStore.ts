import { create } from "zustand";
import type { DebugOptions } from "./debugOptions";
import { createDebugSettings, debugSettingsSchema } from "./debugSettings";
import { debugRepository } from "./debugRepository";

interface DebugRenderState { options: DebugOptions | null; setOptions: (options: DebugOptions) => void }
export const useDebugRenderStore = create<DebugRenderState>(set => ({ options: null, setOptions: options => set({ options }) }));
let loading: Promise<void> | null = null;

/** All canvas modes share the same project-backed render configuration. */
export function loadDebugRenderSettings(): Promise<void> {
   if (useDebugRenderStore.getState().options) return Promise.resolve();
   if (loading) return loading;
   loading = (async () => {
      let options: DebugOptions;
      try { options = (await debugRepository.load()).current; }
      catch {
         try {
            const response = await fetch(`${import.meta.env.BASE_URL}canvas-debug.json`, { cache: "no-store" });
            if (!response.ok) throw new Error("Debug settings unavailable");
            options = debugSettingsSchema.parse(await response.json()).current;
         } catch { options = createDebugSettings().current; }
      }
      // An edit performed while loading must win over an older server response.
      if (!useDebugRenderStore.getState().options) useDebugRenderStore.getState().setOptions(options);
   })().finally(() => { loading = null; });
   return loading;
}
