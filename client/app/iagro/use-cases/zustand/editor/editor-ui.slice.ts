import { editorLayer } from "@/iagro/use-cases/canvas/scene/config/editorPlacement";
import type { EditorSlice, EditorUiSlice } from "./editor.types";

const MODE_KEY = "poultry-track:editor-mode";

function loadEditorMode(): EditorUiSlice["mode"] {
   try {
      const mode = localStorage.getItem(MODE_KEY);
      if (mode === "terrain" || mode === "global" || mode === "optimization") return mode;
   } catch { /* Storage may be unavailable. */ }
   return "placement";
}

export const createEditorUiSlice: EditorSlice<EditorUiSlice> = (set, get) => ({
   scenarioId: "main-3", selectedId: null, layer: "objects", isolated: false,
   mode: loadEditorMode(), focusId: null, cameraRevision: 0,
   navigationTool: "edit", objectTool: "select",
   terrainTool: "select", terrainType: "grass", brushRadius: 0, selectedTerrain: [], lakeRadius: 2, lakePopulation: "random",
   terrainPreset: "paint", terrainTextureVariant: undefined, terrainOrientation: 0, terrainGrowth: 0,
   editing: import.meta.env.VITE_CANVAS_START_EDITING === "true", dragging: false, draft: null, catalogType: "tree", backupName: "", puddleEdit: false, hailPaint: "off", hailBrush: 1,
   litterPaint: "off", litterBrush: 0, lanternEdit: false,
   set: (patch) => {
      if (patch.mode) {
         try { localStorage.setItem(MODE_KEY, patch.mode); } catch { /* Storage may be unavailable. */ }
      }
      set({ ...patch, ...((patch.mode && patch.mode !== get().mode) || patch.editing === false ? { lanternEdit: false } : {}) });
   },
   clearSelection: () => set({ selectedId: null, selectedTerrain: [], focusId: null, draft: null, dragging: false }),
   selectScenario: (scenarioId) => set({ scenarioId, selectedId: null, selectedTerrain: [], focusId: null, draft: null, dragging: false, litterPaint: "off", lanternEdit: false }),
   select: (id) => {
      const state = get();
      const object = state.db.scenarios.find((scene) => scene.id === state.scenarioId)?.objects.find((object) => object.id === id);
      if (object) set({ selectedId: id, layer: editorLayer(object), catalogType: object.object, draft: null, dragging: false,
         focusId: state.focusId ? id : null, cameraRevision: state.cameraRevision + (state.focusId ? 1 : 0) });
   },
   focusSelected: () => {
      const state = get();
      if (state.dragging || !state.selectedId || !state.db.scenarios.find((scene) => scene.id === state.scenarioId)?.objects.some((object) => object.id === state.selectedId)) return;
      set({ focusId: state.selectedId, cameraRevision: state.cameraRevision + 1 });
   },
});
