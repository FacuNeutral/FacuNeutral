import seed from "@/iagro/use-cases/canvas/data/scenarios.json";
import { databaseSchema, scenarioSchema, objectSchema, type SceneObject, type ScenarioDatabase } from "@/iagro/use-cases/canvas/data/scenarioSchema";
import { canPlace, editorLayer, isStructure, snapPosition } from "@/iagro/use-cases/canvas/scene/config/editorPlacement";
import { EditorSnapshot } from "./editor.prototype";
import { resolvedAnimation } from "@/iagro/use-cases/canvas/shared/editorAnimations";
import type { EditorDocumentSlice, EditorSlice } from "./editor.types";
import { objectTerrainSupport } from "@/iagro/use-cases/canvas/scene/terrain/terrainSurface";
import { resizeRiverScenario } from "@/iagro/use-cases/canvas/scene/config/lateralRiver";
import { createMiniLake, createModularTile } from "@/iagro/use-cases/canvas/scene/terrain/modularTilePresets";
import { tileHeight } from "@/iagro/use-cases/canvas/scene/terrain/terrainHeight";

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
      set({ db: snapshot.restore(), scenarioId: snapshot.scenarioId, selectedId: null, selectedTerrain: [], focusId: null, draft: null, dragging: false,
         [direction]: source.slice(0, -1), [opposite]: [...state[opposite], new EditorSnapshot(state.db, state.scenarioId)].slice(-HISTORY_LIMIT),
         revision: state.revision + 1, status: "Cambios pendientes…" });
   };
   return {
      db: databaseSchema.parse(seed), revision: 0, past: [], future: [],
      applyTerrain: (keys) => {
         const state = get();
         if (!editable() || state.dragging || state.terrainTool === "select") return;
         const scene = state.db.scenarios.find(entry => entry.id === state.scenarioId)!;
         const start = -Math.floor(scene.tiles / 2);
         const targets = [...new Set(keys)].filter(key => {
            if (!/^-?\d+,-?\d+$/.test(key)) return false;
            const [x, z] = key.split(",").map(Number);
            return x >= start && z >= start && x < start + scene.tiles && z < start + scene.tiles;
         });
         if (!targets.length) return;
         let cells = { ...scene.terrainCells };
         if (state.terrainTool === "lake") {
            // One random stamp at the selected group's center, one undo step.
            const points = targets.map(key => key.split(",").map(Number));
            const x = Math.round(points.reduce((sum, p) => sum + p[0], 0) / points.length);
            const z = Math.round(points.reduce((sum, p) => sum + p[1], 0) / points.length);
            cells = createMiniLake(scene, x, z, state.lakeRadius, Math.floor(Math.random() * 99999) + 1, state.lakePopulation);
         } else for (const key of targets) {
            const [x, z] = key.split(",").map(Number), cell = { ...cells[key] };
            if (state.terrainTool === "reset") {
               const original = seed.scenarios.find(entry => entry.id === scene.id)?.terrainCells?.[key];
               if (original) cells[key] = structuredClone(original); else delete cells[key];
               continue;
            }
            if (state.terrainTool === "paint" && state.terrainPreset !== "paint") {
               const preset = createModularTile(state.terrainPreset, state.terrainOrientation, state.terrainGrowth);
               // Botanical paint preserves the existing surface, elevation and water.
               cells[key] = preset.vegetation ? { ...cell, present: true, type: preset.type, textureVariant: undefined, vegetation: preset.vegetation, growth: preset.growth, orientation: preset.orientation } : preset;
               continue;
            }
            if (state.terrainTool === "paint") {
               cell.type = state.terrainType;
               cell.textureVariant = state.terrainTextureVariant;
               delete cell.vegetation;
               delete cell.growth;
               delete cell.overgrown;
               if (cell.path) cell.path = Array(25).fill(0);
            }
            else if (state.terrainTool === "flatten") { cell.height = 0; delete cell.surface; delete cell.waterLevel; cell.profile = "flat"; }
            else {
               const height = cell.height ?? tileHeight(scene.relief ?? "flat", x, z, scene.seed ?? 1);
               const min = cell.surface ? Math.min(...cell.surface) - cell.surface[12] : 0;
               const max = cell.surface ? Math.max(...cell.surface) - cell.surface[12] : 0;
               cell.height = Math.max(-20 - min, Math.min(20 - max, height + (state.terrainTool === "raise" ? 0.5 : -0.5)));
            }
            cells[key] = cell;
         }
         state.patchScenario({ terrainCells: cells });
      },
      patchScenario: (patch) => {
         if (!editable() || get().dragging) return false;
         const state = get(), scene = state.db.scenarios.find((entry) => entry.id === state.scenarioId)!;
         const parsed = scenarioSchema.safeParse({ ...scene, ...patch });
         if (!parsed.success) { set({ status: "Ajustes no válidos" }); return false; }
         if (patch.tiles && scene.objects.some((o) => !canPlace({ ...o, free: true }, [], patch.tiles!))) {
            set({ status: "El terreno reducido dejaría objetos fuera. Muévelos primero." }); return false;
         }
         if (JSON.stringify(scene) === JSON.stringify(parsed.data)) return true;
         const updated = patch.tiles && patch.tiles !== scene.tiles && scene.terrainStyle === "riverbank"
            ? resizeRiverScenario(parsed.data, patch.tiles) : parsed.data;
         record({ ...state.db, scenarios: state.db.scenarios.map((entry) => entry.id === scene.id ? updated : entry) }, state.selectedId);
         return true;
      },
      applyDefaults: (type) => {
         const state = get(), scene = state.db.scenarios.find((entry) => entry.id === state.scenarioId)!;
         const defaults = scene.defaults?.[type]; if (!defaults) return false;
         const objects = scene.objects.map((o) => o.object === type ? { ...o, ...defaults } : o);
         if (objects.some((o) => o.object === type && !canPlace(o, objects, scene.tiles, scene.bounds))) {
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
         if ([...objects, ...(draft ? [draft] : [])].some((o) => o.object === type && (o.size < 0.25 || o.size > 3 || !canPlace(o, objects, scene.tiles, scene.bounds)))) {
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
         if (get().draft) { set({ draft: next, layer: editorLayer(next), catalogType: type }); return true; }
         if (!get().commit(next)) return false;
         set({ layer: editorLayer(next), catalogType: type }); return true;
      },
      commit: (object) => {
         if (!editable()) return false;
         const parsed = objectSchema.safeParse(object);
         if (!parsed.success) { set({ status: "Transformación no válida" }); return false; }
         const state = get(), scene = state.db.scenarios.find((scene) => scene.id === state.scenarioId)!;
         if (scene.terrainStyle === "illustrated" && !objectTerrainSupport(scene, parsed.data).supportsObjects) {
            set({ status: "La pieza necesita apoyo sobre terreno seco." }); return false;
         }
         if (!canPlace(object, scene.objects, scene.tiles, scene.bounds)) { set({ status: "Posición fuera del suelo" }); return false; }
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
         if (object.object === "sensor-camera" && (patch.cameraScanAngle !== undefined || patch.cameraScanThickness !== undefined)) {
            const scene = get().db.scenarios.find(entry => entry.id === get().scenarioId)!;
            const scan = { cameraScanAngle: next.cameraScanAngle ?? 42, cameraScanThickness: next.cameraScanThickness ?? .008 };
            const draft = get().draft;
            const saved = get().patchScenario({
               objects: scene.objects.map(entry => entry.object === "sensor-camera" ? { ...entry, ...scan } : entry),
               defaults: { ...scene.defaults, "sensor-camera": { size: 1, animation: "idle", ...scene.defaults?.["sensor-camera"], ...scan } },
            });
            if (saved && draft) set({ draft: { ...next, ...scan } });
            return;
         }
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
