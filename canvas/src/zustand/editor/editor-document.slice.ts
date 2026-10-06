import seed from "@/application/canvas/data/scenarios.json";
import { databaseSchema, scenarioSchema, objectSchema, type SceneObject, type ScenarioDatabase } from "@/application/canvas/data/scenarioSchema";
import { canPlace, isStructure, snapPosition } from "@/application/canvas/scene/config/editorPlacement";
import { EditorSnapshot } from "./editor.prototype";
import { resolvedAnimation } from "@/application/canvas/shared/editorAnimations";
import type { EditorDocumentSlice, EditorSlice } from "./editor.types";

export const HISTORY_LIMIT = 200;
export const createEditorDocumentSlice: EditorSlice<EditorDocumentSlice> = (set, get) => {
   const selected = () => {
      const state = get();
      return state.draft ?? state.db.scenarios.find((scene) => scene.id === state.scenarioId)?.objects.find((object) => object.id === state.selectedId);
   };
   const editable = () => get().ready && !get().busy;
   const record = (database: ScenarioDatabase, selectedId: string | null) => {
      const state = get();
      set({ db: database, selectedId, focusId: selectedId ? state.focusId : null, draft: null, revision: state.revision + 1, status: "Cambios pendientes…",
         past: [...state.past, new EditorSnapshot(state.db, state.scenarioId)].slice(-HISTORY_LIMIT), future: [] });
   };
   const replay = (direction: "past" | "future") => {
      const state = get();
      if (!editable() || state.dragging) return;
      const source = state[direction], target = source[source.length - 1];
      if (!target) return;
      const opposite = direction === "past" ? "future" : "past";
      const snapshot = target.clone();
      set({ db: snapshot.restore(), scenarioId: snapshot.scenarioId, selectedId: null, focusId: null, draft: null, dragging: false,
         [direction]: source.slice(0, -1), [opposite]: [...state[opposite], new EditorSnapshot(state.db, state.scenarioId)].slice(-HISTORY_LIMIT),
         revision: state.revision + 1, status: "Cambios pendientes…" });
   };
   return {
      db: databaseSchema.parse(seed), revision: 0, past: [], future: [],
      patchScenario: (patch) => {
         if (!editable() || get().dragging) return false;
         const state = get(), scene = state.db.scenarios.find((entry) => entry.id === state.scenarioId)!;
         const parsed = scenarioSchema.safeParse({ ...scene, ...patch });
         if (!parsed.success) { set({ status: "Ajustes no válidos" }); return false; }
         if (patch.tiles && scene.objects.some((o) => !canPlace({ ...o, free: true }, [], patch.tiles!))) {
            set({ status: "El terreno reducido dejaría objetos fuera. Muévelos primero." }); return false;
         }
         if (JSON.stringify(scene) === JSON.stringify(parsed.data)) return true;
         record({ ...state.db, scenarios: state.db.scenarios.map((entry) => entry.id === scene.id ? parsed.data : entry) }, state.selectedId);
         return true;
      },
      applyDefaults: (type) => {
         const state = get(), scene = state.db.scenarios.find((entry) => entry.id === state.scenarioId)!;
         const defaults = scene.defaults?.[type]; if (!defaults) return false;
         const objects = scene.objects.map((o) => o.object === type ? { ...o, ...defaults } : o);
         if (objects.some((o) => o.object === type && !canPlace(o, objects, scene.tiles))) {
            set({ status: "El tamaño global sale del terreno. Ajusta el tamaño o las posiciones." }); return false;
         }
         return get().patchScenario({ objects });
      },
      setSizeBase: (type, size) => {
         const state = get();
         if (!editable() || state.dragging || !Number.isFinite(size) || size < 0.25 || size > 3) return false;
         const scene = state.db.scenarios.find((entry) => entry.id === state.scenarioId)!;
         const defaults = scene.defaults?.[type];
         const ratio = size / (defaults?.sizeBase ?? 1);
         const resize = (o: SceneObject) => o.object === type ? { ...o, size: Math.round(o.size * ratio * 1000000) / 1000000 } : o;
         const objects = scene.objects.map(resize);
         const draft = state.draft ? resize(state.draft) : null;
         if ([...objects, ...(draft ? [draft] : [])].some((o) => o.object === type && (o.size < 0.25 || o.size > 3 || !canPlace(o, objects, scene.tiles)))) {
            set({ status: "La base ×1 supera el tamaño permitido o los límites del terreno." }); return false;
         }
         const nextDefaults = { animation: resolvedAnimation({ object: type }), ...defaults, sizeBase: size,
            size: Math.round((defaults?.size ?? 1) * ratio * 1000000) / 1000000 };
         if (nextDefaults.size < 0.25 || nextDefaults.size > 3) {
            set({ status: "La base ×1 supera el tamaño inicial permitido." }); return false;
         }
         if (!get().patchScenario({ objects, defaults: { ...scene.defaults, [type]: nextDefaults } })) return false;
         if (draft) set({ draft });
         return true;
      },
      replaceSelected: (type, variant) => {
         const current = selected(); if (!current || !editable()) return false;
         const scene = get().db.scenarios.find((entry) => entry.id === get().scenarioId)!;
         const next: SceneObject = { ...current, object: type, variant, open: false, animation: undefined, secondary: undefined,
            windIntensity: undefined, ...scene.defaults?.[type] };
         if (isStructure(next)) { next.free = false; next.rotation = (Math.round(next.rotation / 90) * 90 % 360) as SceneObject["rotation"]; }
         next.position = snapPosition(next, next.position[0], next.position[2]);
         if (get().draft) { set({ draft: next, layer: isStructure(next) ? "structures" : "objects", catalogType: type }); return true; }
         if (!get().commit(next)) return false;
         set({ layer: isStructure(next) ? "structures" : "objects", catalogType: type }); return true;
      },
      commit: (object) => {
         if (!editable()) return false;
         const parsed = objectSchema.safeParse(object);
         if (!parsed.success) { set({ status: "Transformación no válida" }); return false; }
         const state = get(), scene = state.db.scenarios.find((scene) => scene.id === state.scenarioId)!;
         if (!canPlace(object, scene.objects, scene.tiles)) { set({ status: "Posición fuera del suelo" }); return false; }
         const previous = scene.objects.find((entry) => entry.id === object.id);
         if (previous && JSON.stringify(previous) === JSON.stringify(object)) { set({ draft: null }); return true; }
         const objects = previous ? scene.objects.map((entry) => entry.id === object.id ? structuredClone(object) : entry) : [...scene.objects, structuredClone(object)];
         record({ ...state.db, scenarios: state.db.scenarios.map((entry) => entry.id === scene.id ? { ...entry, objects } : entry) }, object.id);
         return true;
      },
      remove: () => {
         if (!editable()) return;
         const state = get(), scene = state.db.scenarios.find((scene) => scene.id === state.scenarioId)!;
         if (!scene.objects.some((object) => object.id === state.selectedId)) return;
         record({ ...state.db, scenarios: state.db.scenarios.map((entry) => entry.id === scene.id ? { ...entry, objects: entry.objects.filter((object) => object.id !== state.selectedId) } : entry) }, null);
      },
      patchSelected: (patch) => {
         const object = selected();
         if (!object || !editable()) return;
         const next = { ...object, ...patch };
         next.position = snapPosition(next, next.position[0], next.position[2]);
         if (get().draft) set({ draft: next }); else get().commit(next);
      },
      rotateSelected: (direction = 1) => {
         const object = selected();
         if (!object || get().dragging) return;
         const step = isStructure(object) ? 90 : 45;
         get().patchSelected({ rotation: ((object.rotation + step * direction + 360) % 360) as SceneObject["rotation"] });
      },
      moveSelected: (x, z) => {
         const object = selected();
         if (object && !get().dragging) get().patchSelected({ position: [object.position[0] + x, object.position[1], object.position[2] + z] });
      },
      undo: () => replay("past"), redo: () => replay("future"),
   };
};
