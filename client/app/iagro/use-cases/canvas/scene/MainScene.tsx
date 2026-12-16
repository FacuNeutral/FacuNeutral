import { useEffect } from "react";
import EditorScene from "./EditorScene";
import { useEditorStore } from "@/iagro/use-cases/zustand/editor/editor.store";

export default function MainScene() {
   const scene = useEditorStore((s) => s.db.scenarios.find((p) => p.id === "main-1")!);
   useEffect(() => { void useEditorStore.getState().load(); }, []);
   return <group name="main"><EditorScene scene={scene} /></group>;
}

