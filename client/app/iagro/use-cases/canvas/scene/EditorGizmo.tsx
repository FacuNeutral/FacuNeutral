import { CanvasTexture, SpriteMaterial, SRGBColorSpace } from "three";
import type { ThreeEvent } from "@react-three/fiber";
import type { SceneObject } from "../data/scenarioSchema";
import { useEditorStore } from "@/iagro/use-cases/zustand/editor/editor.store";
import { footprint } from "./config/editorPlacement";

export type DragAxis = "x" | "y" | "z";
interface EditorGizmoProps {
   object: SceneObject;
   onDragStart: (event: ThreeEvent<PointerEvent>, axis: DragAxis) => void;
   onDragMove: (event: ThreeEvent<PointerEvent>) => void;
   onDragEnd: (event: ThreeEvent<PointerEvent>) => void;
}
const COLORS = { x: "#ff6262", y: "#66e589", z: "#61aeff" };
const labels = new Map<DragAxis, SpriteMaterial>();

/** Shared native sprites keep axis labels inside the renderer lifecycle. */
function axisLabel(axis: DragAxis) {
   const cached = labels.get(axis);
   if (cached) return cached;
   const canvas = document.createElement("canvas"); canvas.width = canvas.height = 64;
   const context = canvas.getContext("2d")!;
   context.fillStyle = "#10161eee"; context.beginPath(); context.arc(32, 32, 30, 0, Math.PI * 2); context.fill();
   context.fillStyle = COLORS[axis]; context.font = "500 36px sans-serif"; context.textAlign = "center"; context.textBaseline = "middle"; context.fillText(axis.toUpperCase(), 32, 34);
   const texture = new CanvasTexture(canvas); texture.colorSpace = SRGBColorSpace;
   const material = new SpriteMaterial({ map: texture, depthTest: false, depthWrite: false });
   labels.set(axis, material); return material;
}

export default function EditorGizmo({ object, onDragStart, onDragMove, onDragEnd }: EditorGizmoProps) {
   const ready = useEditorStore((state) => state.ready && !state.busy && !state.dragging);
   const tool = useEditorStore((state) => state.objectTool);
   const bounds = footprint(object);
   const size = Math.max(1.5, bounds.maxX + 0.65, bounds.maxZ + 0.65);
   return <group position={object.position}>
      {tool === "move" && (["x", "y", "z"] as const).map((axis) => <group key={axis}
         rotation={axis === "x" ? [0, 0, -Math.PI / 2] : axis === "z" ? [Math.PI / 2, 0, 0] : [0, 0, 0]}
         onPointerDown={(event) => {
            if (event.button !== 0 || !ready) return;
            if (event.ctrlKey) { event.stopPropagation(); useEditorStore.getState().select(object.id); return; }
            onDragStart(event, axis);
         }}
         onPointerMove={onDragMove} onPointerUp={onDragEnd} onClick={(event) => event.stopPropagation()}>
         <mesh position={[0, size / 2, 0]} renderOrder={10}>
            <cylinderGeometry args={[0.035, 0.035, size, 12]} /><meshBasicMaterial color={COLORS[axis]} depthTest={false} />
         </mesh>
         <mesh position={[0, size, 0]} renderOrder={10}>
            <coneGeometry args={[0.13, 0.32, 12]} /><meshBasicMaterial color={COLORS[axis]} depthTest={false} />
         </mesh>
         <sprite material={axisLabel(axis)} position={[0, size + 0.32, 0]} scale={[0.34, 0.34, 1]} renderOrder={12} raycast={() => null} dispose={null} />
      </group>)}
      {tool === "rotate" && <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={10}
         onPointerDown={(event) => { if (event.button === 0) event.stopPropagation(); }}
         onClick={(event) => { if (event.button !== 0 || !ready || event.delta > 4) return; event.stopPropagation(); useEditorStore.getState().rotateSelected(event.shiftKey ? -1 : 1); }}>
         <torusGeometry args={[size, 0.035, 8, 64]} /><meshBasicMaterial color="#ffc343" depthTest={false} />
      </mesh>}
   </group>;
}
