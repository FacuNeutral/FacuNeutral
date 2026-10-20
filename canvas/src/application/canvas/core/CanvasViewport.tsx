//* @type Component
//* @context Canvas
//* @utility Viewport compartido: canvas de React Three Fiber con camara ortografica isometrica y controles de orbita.

import { Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { WebGLRenderTarget, type OrthographicCamera } from "three";
import type { Scenario } from "../data/scenarioSchema";
import CanvasDebugMode from "../development/debug/CanvasDebugMode";
import { useCanvasDebug } from "../development/debug/debugOptions";
import { Canvas as R3FCanvas, useThree } from "@react-three/fiber";
import { OrbitControls, useProgress } from "@react-three/drei";
import CanvasCaptureBridge from "./CanvasCaptureBridge";
import FpsCounter from "./FpsCounter";

const INITIAL_ZOOM = 80;

/** Submit the initial material programs together before their first synchronous use. */
function PrepareInitialShaders({ onReady }: { onReady: () => void }) {
   const gl = useThree(state => state.gl);
   const scene = useThree(state => state.scene);
   const camera = useThree(state => state.camera);
   const loading = useProgress(state => state.active);
   useEffect(() => {
      if (loading) return;
      let cancelled = false;
      // Effects have now configured the renderer's tone mapping and scene lighting.
      // KHR_parallel_shader_compile lets the driver compile the batch concurrently.
      const prepare = async () => {
         const target = new WebGLRenderTarget(1, 1);
         const previous = gl.getRenderTarget();
         let programs: Promise<unknown>[];
         try {
            programs = [gl.compileAsync(scene, camera)];
            // The composer renders scene materials into a linear intermediate target.
            // Its shader variant differs from rendering directly to the screen.
            gl.setRenderTarget(target);
            programs.push(gl.compileAsync(scene, camera));
         } finally {
            gl.setRenderTarget(previous);
            target.dispose();
         }
         await Promise.all(programs);
      };
      void prepare().catch(error => {
         console.error("Initial canvas shader preparation failed", error);
      }).finally(() => {
         if (!cancelled) onReady();
      });
      return () => { cancelled = true; };
   }, [gl, scene, camera, onReady, loading]);
   return null;
}

export default function CanvasViewport({ children, controlsEnabled = true, onPointerMissed, debugScene, debugDpr }: { children?: ReactNode; controlsEnabled?: boolean; onPointerMissed?: () => void; debugScene?: Scenario; debugDpr?: number }) {
   const [debugging, setDebugging] = useState(false);
   const [prepared, setPrepared] = useState(false);
   const onPrepared = useCallback(() => setPrepared(true), []);
   const cameraRef = useRef<OrthographicCamera | null>(null);
   const debug = useCanvasDebug();
   if (debugging && debugScene) return <CanvasDebugMode source={debugScene} onExit={() => setDebugging(false)} />;
   return (
      <div className="relative h-full w-full">
         {!prepared && <div role="status" className="absolute right-2 top-2 z-10 rounded bg-black/60 px-2 py-1 text-xs text-white">Preparando escena…</div>}
         {prepared && debugDpr === undefined && <FpsCounter cameraRef={cameraRef} initialZoom={INITIAL_ZOOM} />}
         {debugScene && <button className="absolute left-4 top-16 z-20 rounded border border-slate-500 bg-slate-900 px-3 py-2 text-sm text-white" onClick={() => setDebugging(true)}>Debugging</button>}
         <R3FCanvas frameloop={prepared ? "always" : "never"} onCreated={({ camera }) => { cameraRef.current = camera as OrthographicCamera; }} onPointerMissed={onPointerMissed} orthographic shadows="percentage" dpr={debugDpr ?? debug?.dpr ?? [1, 2]} gl={{ preserveDrawingBuffer: true }} camera={{ position: [10, 10, 10], zoom: INITIAL_ZOOM, near: 0.1, far: 200 }}>
            <CanvasCaptureBridge />
            <OrbitControls makeDefault enabled={controlsEnabled} />
            <Suspense fallback={null}>{children}{!prepared && <PrepareInitialShaders onReady={onPrepared} />}</Suspense>
         </R3FCanvas>
      </div>
   );
}
