//* @type Component
//* @context Canvas
//* @utility Main farm scene with tiled terrain, connected pens and three exterior houses.

import { useEffect } from "react";
import { useEditorStore } from "@/zustand/editor/editor.store";
import EditorScene from "./scene/EditorScene";
import ScenarioEditor from "./ui/ScenarioEditor";
import CanvasViewport from "./core/CanvasViewport";

export default function Canvas() {
   const editing = useEditorStore(s => s.editing);
   const scene = useEditorStore(s => s.db.scenarios.find(p => p.id === "main-3")!);
   useEffect(() => { void useEditorStore.getState().load(); }, []);
   if (editing) return <ScenarioEditor />;
   return <CanvasViewport debugScene={scene}><EditorScene scene={scene} /></CanvasViewport>;
}
