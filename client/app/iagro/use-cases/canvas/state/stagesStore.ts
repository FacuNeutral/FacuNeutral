import { staticCanvas } from "../../staticCanvas";
import { create } from "zustand";
import stageDefaults from "../data/stages.json";
import profileDefaults from "../data/entity-profiles.json";
import { stagesSchema, entityProfilesSchema, type Stage, type StagesDatabase, type EntityProfiles } from "../data/stageSchema";
import type { ControlId } from "../data/scenarioControls";

interface StageState {
   database: StagesDatabase; profiles: EntityProfiles; loaded: boolean; status: string;
   active: { scenario: ControlId; stage: string }; elapsed: number; cycle: number; supplySackStowed: boolean; playing: boolean; showColliders: boolean;
   farmerEnteredCorral: boolean; entityFound: boolean; entityRescueComplete: boolean; entityCarried: boolean; entityAtDoor: boolean;
   supplyLevels: { corn: number; water: number } | null;
   load: () => Promise<void>; save: () => Promise<void>;
   activate: (scenario: ControlId, stage?: string) => void;
   patch: (scenario: ControlId, id: string, patch: Partial<Stage>) => void;
   setProfiles: (profiles: EntityProfiles) => void;
}
export const ACTOR_DISSOLVE_MS = 110;
/** Scripted scenarios share one rate so travel, interactions and timeline events stay synchronized. */
export const stagePlaybackRate = (scenario: ControlId) => scenario === "storm" || scenario === "supplies" ? 1.3 : 1;
let dissolveStarted = -Infinity;
export function startActorDissolve() { dissolveStarted = performance.now(); }
export function actorCoverage() {
   return Math.min(1, Math.abs(performance.now() - dissolveStarted - ACTOR_DISSOLVE_MS) / ACTOR_DISSOLVE_MS);
}

let loading: Promise<void> | undefined, saving: Promise<void> | undefined, revision = 0;
export const useStages = create<StageState>((set, get) => ({
   database: stagesSchema.parse(stageDefaults), profiles: entityProfilesSchema.parse(profileDefaults),
   loaded: false, status: "loading", active: { scenario: "system", stage: "introduction" }, elapsed: 0, cycle: 0, supplySackStowed: false, playing: true, showColliders: false,
   farmerEnteredCorral: false, entityFound: false, entityRescueComplete: false, entityCarried: false, entityAtDoor: false,
   supplyLevels: null,
   load: () => loading ??= (async () => {
      if (staticCanvas) {
         set({ loaded: true, status: "readonly" });
         return;
      }
      try {
         const responses = await Promise.all([fetch("/api/stages"), fetch("/api/entity-profiles")]);
         if (responses.some(r => !r.ok)) throw new Error("Cannot load stage databases");
         const [stages, profiles] = await Promise.all(responses.map(r => r.json()));
         set({ database: stagesSchema.parse(stages), profiles: entityProfilesSchema.parse(profiles), loaded: true, status: "saved" });
      } catch {
         set({ loaded: false, status: "error" }); loading = undefined;
      }
   })(),
   activate: (scenario, id) => {
      const stage = get().database.scenarios[scenario].find(s => s.id === id) ?? get().database.scenarios[scenario].find(s => s.scene);
      if (!stage || (get().active.scenario === scenario && get().active.stage === stage.id)) return;
      set({ active: { scenario, stage: stage.id }, elapsed: 0, supplySackStowed: false, supplyLevels: null, farmerEnteredCorral: false, entityFound: false, entityRescueComplete: false, entityCarried: false, entityAtDoor: false, cycle: get().cycle + 1 });
   },
   patch: (scenario, id, patch) => {
      if (!get().loaded || get().status === "readonly") return;
      const database = stagesSchema.parse({ ...get().database, scenarios: { ...get().database.scenarios,
         [scenario]: get().database.scenarios[scenario].map(stage => stage.id === id ? { ...stage, ...patch } : stage) } });
      set({ database }); revision++; void get().save();
   },
   setProfiles: profiles => {
      if (!get().loaded || get().status === "readonly") return;
      set({ profiles: entityProfilesSchema.parse(profiles) }); revision++; void get().save();
   },
   save: () => {
      if (staticCanvas) return Promise.resolve();
      if (saving) return saving;
      saving = (async () => {
         set({ status: "saving" });
         try {
            let saved: number;
            do {
               saved = revision;
               for (const [endpoint, database] of [["stages", get().database], ["entity-profiles", get().profiles]] as const) {
                  const response = await fetch(`/api/${endpoint}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(database) });
                  if (!response.ok) throw new Error("Cannot save stage database");
               }
            } while (saved !== revision);
            set({ status: "saved" });
         } catch { set({ status: "error" }); } finally { saving = undefined; }
      })(); return saving;
   },
}));

/** Only the mounted simulation advances time, so loading and hidden scenes stay paused. */
export function advanceStage(delta: number, allowWithoutScene = false) {
   const state = useStages.getState();
   const stage = state.database.scenarios[state.active.scenario].find(s => s.id === state.active.stage);
   if (!state.playing || !stage || (!stage.scene && !allowWithoutScene)) return;
   const elapsed = state.elapsed + delta;
   if (stage.duration === 0) useStages.setState({ elapsed });
   else if (elapsed >= stage.duration && stage.loop) useStages.setState({ elapsed: elapsed % stage.duration, cycle: state.cycle + 1 });
   else useStages.setState({ elapsed: Math.min(elapsed, stage.duration) });
}
