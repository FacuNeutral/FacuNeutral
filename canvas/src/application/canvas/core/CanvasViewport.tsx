//* @type Component
//* @context Canvas
//* @utility Viewport compartido: canvas de React Three Fiber con camara ortografica isometrica y controles de orbita.

import { Suspense, useRef, useState, type ReactNode } from "react";
import type { OrthographicCamera } from "three";
import type { Scenario } from "../data/scenarioSchema";
import CanvasDebugMode from "../development/debug/CanvasDebugMode";
import { useCanvasDebug } from "../development/debug/debugOptions";
import { Canvas as R3FCanvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import CanvasCaptureBridge from "./CanvasCaptureBridge";
import FpsCounter from "./FpsCounter";

const INITIAL_ZOOM = 80;

export default function CanvasViewport({ children, controlsEnabled = true, onPointerMissed, debugScene, debugDpr }: { children?: ReactNode; controlsEnabled?: boolean; onPointerMissed?: () => void; debugScene?: Scenario; debugDpr?: number }) {
   const [debugging, setDebugging] = useState(false);
   const cameraRef = useRef<OrthographicCamera | null>(null);
   const debug = useCanvasDebug();
   if (debugging && debugScene) return <CanvasDebugMode source={debugScene} onExit={() => setDebugging(false)} />;
   return (
      <div className="relative h-full w-full">
         {debugDpr === undefined && <FpsCounter cameraRef={cameraRef} initialZoom={INITIAL_ZOOM} />}
         {debugScene && <button className="absolute left-4 top-16 z-20 rounded border border-slate-500 bg-slate-900 px-3 py-2 text-sm text-white" onClick={() => setDebugging(true)}>Debugging</button>}
         <R3FCanvas onCreated={({ camera }) => { cameraRef.current = camera as OrthographicCamera; }} onPointerMissed={onPointerMissed} orthographic shadows="percentage" dpr={debugDpr ?? debug?.dpr ?? [1, 2]} gl={{ preserveDrawingBuffer: true }} camera={{ position: [10, 10, 10], zoom: INITIAL_ZOOM, near: 0.1, far: 200 }}>
            <CanvasCaptureBridge />
            <OrbitControls makeDefault enabled={controlsEnabled} />
            <Suspense fallback={null}>{children}</Suspense>
         </R3FCanvas>
      </div>
   );
}
