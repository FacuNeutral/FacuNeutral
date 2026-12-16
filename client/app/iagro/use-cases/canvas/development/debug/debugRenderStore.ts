import { staticCanvas } from "@/iagro/use-cases/staticCanvas";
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
      const fromFile = async () => {
         const response = await fetch(`${import.meta.env.BASE_URL}canvas-debug.json`, { cache: "no-store" });
         if (!response.ok) throw new Error("Debug settings unavailable");
         return debugSettingsSchema.parse(await response.json()).current;
      };
      let options: DebugOptions;
      try {
         options = staticCanvas ? await fromFile() : await debugRepository.load().then(data => data.current).catch(fromFile);
      } catch { options = createDebugSettings().current; }
      // An edit performed while loading must win over an older server response.
      if (!useDebugRenderStore.getState().options) useDebugRenderStore.getState().setOptions(options);
   })().finally(() => { loading = null; });
   return loading;
}
