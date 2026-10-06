import { Html } from "@react-three/drei";
import type { ThreeEvent } from "@react-three/fiber";
import type { SceneObject } from "../data/scenarioSchema";
import { useEditorStore } from "@/zustand/editor/editor.store";
import { footprint, isStructure, objectSlot } from "./config/editorPlacement";
import { sandboxDimensions } from "./config/sandboxSizing";

export type DragAxis = "x" | "z";
interface EditorGizmoProps {
   object: SceneObject;
   onDragStart: (event: ThreeEvent<PointerEvent>, axis: DragAxis) => void;
   onDragMove: (event: ThreeEvent<PointerEvent>) => void;
   onDragEnd: (event: ThreeEvent<PointerEvent>) => void;
}

export default function EditorGizmo({ object, onDragStart, onDragMove, onDragEnd }: EditorGizmoProps) {
   const rotate = useEditorStore((state) => state.rotateSelected);
   const ready = useEditorStore((state) => state.ready && !state.busy && !state.dragging);
   const height = sandboxDimensions(objectSlot(object)).height * object.size;
   const step = isStructure(object) ? 90 : 45;
   const bounds = footprint(object);
   const size = Math.max(1.5, bounds.maxX + 0.65, bounds.maxZ + 0.65);
   return <group position={object.position}>
      {(["x", "z"] as const).map((axis) => <group key={axis}
         rotation={axis === "x" ? [0, 0, -Math.PI / 2] : [Math.PI / 2, 0, 0]}
         onPointerDown={(event) => {
            if (event.button !== 0 || !ready) return;
            if (event.ctrlKey) { event.stopPropagation(); useEditorStore.getState().select(object.id); return; }
            onDragStart(event, axis);
         }}
         onPointerMove={onDragMove} onPointerUp={onDragEnd} onClick={(event) => {
            event.stopPropagation(); const state = useEditorStore.getState();
            if (event.ctrlKey && event.shiftKey && state.focusEnabled) state.set({ focusId: object.id, cameraRevision: state.cameraRevision + 1 });
         }}>
         <mesh position={[0, size / 2, 0]} renderOrder={10}>
            <cylinderGeometry args={[0.045, 0.045, size, 8]} /><meshBasicMaterial color={axis === "x" ? "#ff6b68" : "#62b5ff"} depthTest={false} />
         </mesh>
         <mesh position={[0, size, 0]} renderOrder={10}>
            <coneGeometry args={[0.16, 0.4, 8]} /><meshBasicMaterial color={axis === "x" ? "#ff6b68" : "#62b5ff"} depthTest={false} />
         </mesh>
      </group>)}
      <Html center style={{ pointerEvents: "none" }} position={[0, height + 0.7, 0]} zIndexRange={[20, 0]}>
         <div className="pointer-events-auto -translate-y-10 flex items-center gap-1 rounded-lg border border-neutral-600 bg-neutral-950/90 p-1 text-white shadow-lg"
            onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
            <button aria-label={`Girar izquierda ${step}°`} title={`Girar −${step}°`} className="rounded px-2 py-1 hover:bg-neutral-700 disabled:opacity-40" disabled={!ready} onClick={() => rotate(-1)}>↶</button>
            <span className="min-w-10 text-center text-xs">{object.rotation}°</span>
            <button aria-label={`Girar derecha ${step}°`} title={`Girar +${step}°`} className="rounded px-2 py-1 hover:bg-neutral-700 disabled:opacity-40" disabled={!ready} onClick={() => rotate(1)}>↷</button>
         </div>
      </Html>
   </group>;
}
