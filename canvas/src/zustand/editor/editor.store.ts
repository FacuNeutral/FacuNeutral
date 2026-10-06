import { create } from "zustand";
import { createEditorUiSlice } from "./editor-ui.slice";
import { createEditorDocumentSlice } from "./editor-document.slice";
import { createEditorPersistenceSlice } from "./editor-persistence.slice";
import type { EditorStore } from "./editor.types";

export function createEditorStore() {
   return create<EditorStore>()((...args) => ({
      ...createEditorUiSlice(...args), ...createEditorDocumentSlice(...args), ...createEditorPersistenceSlice(...args),
   }));
}
export const useEditorStore = createEditorStore();
let timer: ReturnType<typeof setTimeout>;
useEditorStore.subscribe((state, previous) => {
   if (state.revision !== previous.revision && state.ready) {
      clearTimeout(timer);
      timer = setTimeout(() => void state.save(), 650);
   }
});
