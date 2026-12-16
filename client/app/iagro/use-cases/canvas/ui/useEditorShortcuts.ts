import { useEffect } from "react";
import { useEditorStore } from "@/iagro/use-cases/zustand/editor/editor.store";
import { TILE_SIZE } from "../scene/terrain/terrain.types";

/** Activate editor tools without changing native OrbitControls bindings. */
export function useEditorShortcuts() {
   useEffect(() => {
      const key = (event: KeyboardEvent) => {
         if (event.defaultPrevented) return;
         const target = event.target as HTMLElement;
         if (target.closest("input, select, textarea, [contenteditable=true]")) return;
         const state = useEditorStore.getState();
         if (event.key === "Escape") { event.preventDefault(); state.clearSelection(); state.set({ lanternEdit: false }); return; }
         const key = event.key.toLowerCase();
         if ((event.ctrlKey || event.metaKey) && !event.altKey && key === "z") {
            event.preventDefault(); (event.shiftKey ? state.redo : state.undo)(); return;
         }
         if (event.ctrlKey || event.metaKey || event.altKey || state.dragging) return;
         const activate = () => { event.preventDefault(); window.dispatchEvent(new Event("editor-tool-activate")); };
         if (key === "c") { activate(); state.set({ navigationTool: "camera" }); return; }
         if (key === "f") { activate(); state.focusSelected(); return; }
         if (!state.ready || state.busy) return;
         if (key === "s" && !event.shiftKey && state.mode === "terrain") {
            activate(); state.set({ navigationTool: "edit", terrainTool: "select" }); return;
         }
         if (key === "m" || key === "s" || key === "t") {
            activate();
            state.set({ mode: "placement", navigationTool: "edit", objectTool: key === "m" ? "move" : key === "t" ? "scale" : event.shiftKey ? "rotate" : "select" });
            return;
         }
         if (key === "b" || key === "e" || key === "l") {
            activate(); if (state.mode !== "terrain") state.clearSelection();
            state.set({ mode: "terrain", navigationTool: "edit", terrainTool: key === "b" ? "paint" : key === "e" ? event.shiftKey ? "lower" : "raise" : event.shiftKey ? "reset" : "flatten" });
            return;
         }
         if (state.mode === "placement" && state.navigationTool === "edit") {
            if (key === "r") { event.preventDefault(); state.rotateSelected(event.shiftKey ? -1 : 1); }
            else if (event.key === "Delete" && !state.draft) { event.preventDefault(); state.remove(); }
            else if (state.selectedId && state.objectTool === "move" && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
               event.preventDefault();
               state.moveSelected(event.key === "ArrowLeft" ? -TILE_SIZE : event.key === "ArrowRight" ? TILE_SIZE : 0,
                  event.key === "ArrowUp" ? -TILE_SIZE : event.key === "ArrowDown" ? TILE_SIZE : 0);
            }
         }
      };
      window.addEventListener("keydown", key);
      return () => window.removeEventListener("keydown", key);
   }, []);
}
