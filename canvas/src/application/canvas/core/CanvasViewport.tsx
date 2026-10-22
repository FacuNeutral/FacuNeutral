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
import { LoadingSession } from "./loadingSession";
import { useLoadingSession } from "./loadingContext";
import { LoadingHologramRenderer } from "./LoadingHologram";

const INITIAL_ZOOM = 80;
// Keep preview framing intact when loading state rerenders the viewport.
const INITIAL_CAMERA = { position: [10, 10, 10] as [number, number, number], zoom: INITIAL_ZOOM, near: 0.1, far: 200 };

/** Submit the initial material programs together before their first synchronous use. */
function PrepareInitialShaders({ onReady }: { onReady: () => void }) {
   const gl = useThree(state => state.gl);
   const scene = useThree(state => state.scene);
   const camera = useThree(state => state.camera);
   const loading = useProgress(state => state.active);
   const report = useLoadingSession()?.report;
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
         if (!cancelled) { onReady(); report?.({ progress: 100, label: "Escenario listo", complete: true }); }
      });
      return () => { cancelled = true; };
   }, [gl, scene, camera, onReady, loading, report]);
   return null;
}

export default function CanvasViewport({ children, controlsEnabled = true, onPointerMissed, debugScene, loadingScene, debugDpr }: { children?: ReactNode; controlsEnabled?: boolean; onPointerMissed?: () => void; debugScene?: Scenario; loadingScene?: Scenario; debugDpr?: number }) {
   const [debugging, setDebugging] = useState(() => {
      try { return localStorage.getItem("poultry-track:canvas-debugging") === "true"; } catch { return false; }
   });
   useEffect(() => {
      if (!debugScene) return;
      try { localStorage.setItem("poultry-track:canvas-debugging", String(debugging)); } catch { /* Storage may be unavailable. */ }
   }, [debugging, debugScene]);
   const [preparedId, setPreparedId] = useState<string | null>(null);
   const sessionId = loadingScene?.id ?? "preview";
   const prepared = preparedId === sessionId;
   const onPrepared = useCallback(() => setPreparedId(sessionId), [sessionId]);
   const [retiredLoadingId, setRetiredLoadingId] = useState<string | null>(null);
   const onLoadingComplete = useCallback(() => {
      setRetiredLoadingId(sessionId);
      onPrepared();
   }, [sessionId, onPrepared]);
   const cameraRef = useRef<OrthographicCamera | null>(null);
   const debug = useCanvasDebug();
   const fullScene = loadingScene;
   if (debugging && debugScene) return <CanvasDebugMode source={debugScene} onExit={() => setDebugging(false)} />;
   return (
      <div className="relative h-full w-full">
         <LoadingSession key={fullScene?.id ?? "preview"} settings={fullScene?.loading} atmosphere={fullScene?.atmosphere} onComplete={onLoadingComplete}>
         {prepared && debugDpr === undefined && <FpsCounter cameraRef={cameraRef} initialZoom={INITIAL_ZOOM} />}
         {debugScene && <button className="absolute left-4 top-16 z-20 rounded border border-slate-500 bg-slate-900 px-3 py-2 text-sm text-white" onClick={() => setDebugging(true)}>Debugging</button>}
         <R3FCanvas frameloop="always" onCreated={({ camera }) => { cameraRef.current = camera as OrthographicCamera; }} onPointerMissed={onPointerMissed} orthographic shadows="percentage" dpr={debugDpr ?? debug?.dpr ?? [1, 2]} gl={{ preserveDrawingBuffer: true }} camera={INITIAL_CAMERA}>
            <CanvasCaptureBridge />
            {retiredLoadingId !== sessionId && <LoadingHologramRenderer />}
            <OrbitControls makeDefault enabled={controlsEnabled} />
            <Suspense fallback={null}>{children}{!fullScene && !prepared && <PrepareInitialShaders onReady={onPrepared} />}</Suspense>
         </R3FCanvas>
         </LoadingSession>
      </div>
   );
}
