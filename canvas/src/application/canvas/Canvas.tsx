//* @type Component
//* @context Canvas
//* @utility Main farm scene with tiled terrain, connected pens and three exterior houses.

import { useEffect, useState } from "react";
import { useEditorStore } from "@/zustand/editor/editor.store";
import EditorScene from "./scene/EditorScene";
import ScenarioEditor from "./ui/ScenarioEditor";
import CanvasViewport from "./core/CanvasViewport";

export default function Canvas() {
   const editing = useEditorStore(s => s.editing);
   const scene = useEditorStore(s => s.db.scenarios.find(p => p.id === "main-3")!);
   const [loaded, setLoaded] = useState(false);
   useEffect(() => { void useEditorStore.getState().load().finally(() => setLoaded(true)); }, []);
   if (!loaded) return <div role="status" className="flex h-full items-center justify-center text-sm text-slate-300">Cargando escenario…</div>;
   if (editing) return <ScenarioEditor />;
   return <CanvasViewport loadingScene={scene} debugScene={scene}><EditorScene scene={scene} /></CanvasViewport>;
}
