//* @type Component
//* @context Canvas
//* @utility Viewport compartido: canvas de React Three Fiber con camara ortografica isometrica y controles de orbita.

import { Suspense, useCallback, useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { WebGLRenderer, WebGLRenderTarget, type OrthographicCamera, type WebGLRendererParameters } from "three";
import type { Scenario } from "../data/scenarioSchema";
import { useCanvasDebug } from "../development/debug/debugOptions";
import { Canvas as R3FCanvas, useThree } from "@react-three/fiber";
import { OrbitControls, useProgress } from "@react-three/drei";
import CanvasCaptureBridge from "./CanvasCaptureBridge";
import FpsCounter from "./FpsCounter";
import { LoadingSession } from "./loadingSession";
import { useLoadingSession } from "./loadingContext";
import { LoadingHologramRenderer } from "./LoadingHologram";
import CanvasResolutionBoundary from "./CanvasResolutionBoundary";
import { DEFAULT_OPTIMIZATION, optimizationPolicy } from "../scene/optimization";
import { limitCanvasRenderer } from "./canvasResolution";

const INITIAL_ZOOM = 80;
// Keep preview framing intact when loading state rerenders the viewport.
const INITIAL_CAMERA = { position: [10, 10, 10] as [number, number, number], zoom: INITIAL_ZOOM, near: 0.1, far: 200 };
const createRenderer = (defaults: WebGLRendererParameters) => limitCanvasRenderer(new WebGLRenderer({ ...defaults, preserveDrawingBuffer: true }));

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

export interface CanvasViewControls {
   zoom: (factor: number) => void;
   reset: () => void;
}

export default function CanvasViewport({ children, controlsEnabled = true, onPointerMissed, loadingScene, debugDpr, showDiagnostics = true, viewControlsRef, onLoadingComplete, onLoadingFinishing }: { children?: ReactNode; controlsEnabled?: boolean; onPointerMissed?: () => void; loadingScene?: Scenario; debugDpr?: number; showDiagnostics?: boolean; viewControlsRef?: Ref<CanvasViewControls>; onLoadingComplete?: () => void; onLoadingFinishing?: () => void }) {
   const [preparedId, setPreparedId] = useState<string | null>(null);
   const sessionId = loadingScene?.id ?? "preview";
   const prepared = preparedId === sessionId;
   const onPrepared = useCallback(() => setPreparedId(sessionId), [sessionId]);
   const [retiredLoadingId, setRetiredLoadingId] = useState<string | null>(null);
   const handleLoadingComplete = useCallback(() => {
      setRetiredLoadingId(sessionId);
      onPrepared();
      onLoadingComplete?.();
   }, [sessionId, onPrepared, onLoadingComplete]);
   const cameraRef = useRef<OrthographicCamera | null>(null);
   const orbitRef = useRef<OrbitControlsImpl | null>(null);
   useEffect(() => {
      if (prepared) orbitRef.current?.saveState();
   }, [prepared]);
   useImperativeHandle(viewControlsRef, () => ({
      zoom: factor => {
         const camera = cameraRef.current;
         if (!camera || !controlsEnabled) return;
         camera.zoom = Math.max(5, Math.min(600, camera.zoom * factor));
         camera.updateProjectionMatrix();
         orbitRef.current?.update();
      },
      reset: () => orbitRef.current?.reset(),
   }), [controlsEnabled]);
   const debug = useCanvasDebug();
   const fullScene = loadingScene;
   return (
      <CanvasResolutionBoundary requestedDpr={debugDpr ?? debug?.dpr ?? (loadingScene ? optimizationPolicy(loadingScene.optimization?.mode ?? DEFAULT_OPTIMIZATION.mode).dpr : undefined)}>{dpr => <>
         <LoadingSession key={fullScene?.id ?? "preview"} settings={fullScene?.loading} atmosphere={fullScene?.atmosphere} onComplete={handleLoadingComplete} onFinishing={onLoadingFinishing}>
         {import.meta.env.VITE_PRODUCTION?.toLowerCase() !== "true" && showDiagnostics && prepared && debugDpr === undefined && <FpsCounter cameraRef={cameraRef} initialZoom={INITIAL_ZOOM} />}
         <R3FCanvas frameloop="always" onCreated={({ camera }) => { cameraRef.current = camera as OrthographicCamera; }} onPointerMissed={onPointerMissed} orthographic shadows="percentage" dpr={dpr} gl={createRenderer} camera={INITIAL_CAMERA}>
            <CanvasCaptureBridge />
            {retiredLoadingId !== sessionId && <LoadingHologramRenderer />}
            <OrbitControls ref={orbitRef} makeDefault enabled={controlsEnabled} />
            <Suspense fallback={null}>{children}{!fullScene && !prepared && <PrepareInitialShaders onReady={onPrepared} />}</Suspense>
         </R3FCanvas>
         </LoadingSession>
      </>}</CanvasResolutionBoundary>
   );
}
