import { isStructure } from "@/application/canvas/scene/config/editorPlacement";
import type { EditorSlice, EditorUiSlice } from "./editor.types";

export const createEditorUiSlice: EditorSlice<EditorUiSlice> = (set, get) => ({
   scenarioId: "main-1", selectedId: null, layer: "objects", isolated: false,
   mode: "placement", focusId: null, cameraRevision: 0,
   navigationTool: "edit", objectTool: "select",
   terrainTool: "paint", terrainType: "grass", brushRadius: 0,
   editing: false, dragging: false, draft: null, catalogType: "tree", backupName: "",
   set: (patch) => set(patch),
   clearSelection: () => set({ selectedId: null, focusId: null, draft: null, dragging: false }),
   selectScenario: (scenarioId) => set({ scenarioId, selectedId: null, focusId: null, draft: null, dragging: false }),
   select: (id) => {
      const state = get();
      const object = state.db.scenarios.find((scene) => scene.id === state.scenarioId)?.objects.find((object) => object.id === id);
      if (object) set({ selectedId: id, layer: isStructure(object) ? "structures" : "objects", catalogType: object.object, draft: null, dragging: false,
         focusId: state.focusId ? id : null, cameraRevision: state.cameraRevision + (state.focusId ? 1 : 0) });
   },
   focusSelected: () => {
      const state = get();
      if (state.dragging || !state.selectedId || !state.db.scenarios.find((scene) => scene.id === state.scenarioId)?.objects.some((object) => object.id === state.selectedId)) return;
      set({ focusId: state.selectedId, cameraRevision: state.cameraRevision + 1 });
   },
});
