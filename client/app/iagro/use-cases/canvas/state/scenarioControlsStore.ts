import { staticCanvas } from "../../staticCanvas";
import { create } from "zustand";
import defaults from "../data/scneraies.json";
import { controlsDatabaseSchema, type ControlId, type ControlProfile, type ControlsDatabase } from "../data/scenarioControls";

interface ControlsState {
   database: ControlsDatabase;
   loaded: boolean;
   status: "loading" | "saved" | "saving" | "error" | "readonly";
   load: () => Promise<void>;
   select: (id: ControlId) => void;
   patch: (id: ControlId, patch: Partial<ControlProfile>) => void;
   save: () => Promise<void>;
}
let loading: Promise<void> | undefined;
let saving: Promise<void> | undefined;
let revision = 0;

export const useScenarioControls = create<ControlsState>((set, get) => ({
   database: controlsDatabaseSchema.parse(defaults), loaded: false, status: "loading",
   load: () => loading ??= (async () => {
      if (staticCanvas) {
         set({ loaded: true, status: "readonly" });
         return;
      }
      try {
         const response = await fetch("/api/scneraies");
         if (!response.ok) throw new Error("Cannot load controls");
         const database = controlsDatabaseSchema.parse(await response.json());
         set({ database, loaded: true, status: "saved" });
      } catch {
         set({ loaded: false, status: "error" });
         loading = undefined;
      }
   })(),
   select: id => {
      if (!get().loaded) return;
      set(state => ({ database: { ...state.database, selected: id } }));
      revision++;
      void get().save();
   },
   patch: (id, patch) => {
      if (!get().loaded) return;
      set(state => ({ database: { ...state.database, profiles: { ...state.database.profiles,
         [id]: { ...state.database.profiles[id], ...patch } } } }));
      revision++;
      void get().save();
   },
   save: () => {
      if (staticCanvas) return Promise.resolve();
      if (saving) return saving;
      saving = (async () => {
         set({ status: "saving" });
         try {
            let savedRevision: number;
            do {
               savedRevision = revision;
               const response = await fetch("/api/scneraies", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(get().database) });
               if (!response.ok) throw new Error("Cannot save controls");
            } while (savedRevision !== revision);
            set({ status: "saved" });
         } catch { set({ status: "error" }); }
         finally { saving = undefined; }
      })();
      return saving;
   },
}));
