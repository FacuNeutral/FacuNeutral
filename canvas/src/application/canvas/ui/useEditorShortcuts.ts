import { useEffect, type RefObject } from "react";
import { useEditorStore } from "@/zustand/editor/editor.store";

/** Capture rotation before OrbitControls so one wheel gesture cannot also zoom. */
export function useEditorShortcuts(viewport: RefObject<HTMLDivElement>) {
   useEffect(() => {
      const key = (event: KeyboardEvent) => {
         const state = useEditorStore.getState();
         if (event.key === "Escape") { event.preventDefault(); state.clearSelection(); return; }
         if ((event.target as HTMLElement).closest("input, select, textarea, [contenteditable=true]")) return;
         const key = event.key.toLowerCase();
         if (event.ctrlKey && !event.altKey && key === "z") { event.preventDefault(); (event.shiftKey ? state.redo : state.undo)(); }
         else if (!event.ctrlKey && !event.altKey && key === "r") { event.preventDefault(); state.rotateSelected(event.shiftKey ? -1 : 1); }
         else if (event.key === "Delete" && !state.draft) { event.preventDefault(); state.remove(); }
      };
      let wheelDistance = 0, lastWheel = 0;
      const wheel = (event: WheelEvent) => {
         const state = useEditorStore.getState();
         if ((!state.selectedId && !state.draft) || !state.ready || state.busy || state.dragging || event.deltaY === 0) return;
         event.preventDefault(); event.stopPropagation();
         const now = Date.now();
         if (now - lastWheel > 180 || Math.sign(wheelDistance) !== Math.sign(event.deltaY)) wheelDistance = 0;
         lastWheel = now;
         wheelDistance += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 800 : 1);
         if (Math.abs(wheelDistance) >= 60) {
            state.rotateSelected(wheelDistance > 0 ? 1 : -1);
            wheelDistance = 0;
         }
      };
      const element = viewport.current;
      element?.addEventListener("wheel", wheel, { capture: true, passive: false });
      window.addEventListener("keydown", key);
      return () => { element?.removeEventListener("wheel", wheel, true); window.removeEventListener("keydown", key); };
   }, [viewport]);
}
