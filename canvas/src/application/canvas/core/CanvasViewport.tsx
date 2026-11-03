//* @type Component
//* @context Canvas
//* @utility Viewport compartido: canvas de React Three Fiber con camara ortografica isometrica y controles de orbita.

import { Suspense, useCallback, useContext, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { WebGLRenderer, WebGLRenderTarget, type OrthographicCamera, type WebGLRendererParameters } from "three";
import type { Scenario } from "../data/scenarioSchema";
import { useCanvasDebug } from "../development/debug/debugOptions";
import { Canvas as R3FCanvas, useThree } from "@react-three/fiber";
import { OrbitControls, useProgress } from "@react-three/drei";
import CanvasCaptureBridge from "./CanvasCaptureBridge";
import FpsCounter from "./FpsCounter";
import ViewportMetrics, { type ViewportSample } from "./ViewportMetrics";
import { LoadingSession } from "./loadingSession";
import { type LoadingSnapshot, useLoadingSession } from "./loadingContext";
import { LoadingHologramRenderer } from "./LoadingHologram";
import CanvasResolutionBoundary from "./CanvasResolutionBoundary";
import { DEFAULT_OPTIMIZATION, optimizationPolicy } from "../scene/optimization";
import { limitCanvasRenderer } from "./canvasResolution";
import { PersistentViewportContext } from "./persistentViewportContext";
import { useTerrainTextureQuality } from "../state/terrainTextureQuality";
import { useTerrainTextureTuning } from "../state/terrainTextureTuning";

const INITIAL_ZOOM = 80;
// Keep preview framing intact when loading state rerenders the viewport.
const INITIAL_CAMERA = { position: [10, 10, 10] as [number, number, number], zoom: INITIAL_ZOOM, near: 0.1, far: 200 };
const createRenderer = (defaults: WebGLRendererParameters) => limitCanvasRenderer(new WebGLRenderer({ ...defaults, preserveDrawingBuffer: true }));

/** Drive the entire R3F frame (animations, controls and effects) at at most 60 Hz. */
export function CappedFrameLoop({ active }: { active: boolean }) {
   const advance = useThree(state => state.advance);
   const clock = useThree(state => state.clock);
   useEffect(() => {
      if (!active) return;
      const interval = 1000 / 60;
      let request = 0;
      let previous = performance.now();
      let elapsed = clock.elapsedTime;
      let budget = 0;
      const frame = (now: number) => {
         request = requestAnimationFrame(frame);
         const delta = now - previous;
         previous = now;
         if (document.hidden) { budget = 0; return; }
         elapsed += delta / 1000;
         budget += delta;
         if (budget + 0.000001 < interval) return;
         // Retain fractional cadence on high-refresh displays without catch-up renders.
         budget = (budget + 0.000001) % interval;
         advance(elapsed, true);
      };
      request = requestAnimationFrame(frame);
      return () => cancelAnimationFrame(request);
   }, [active, advance, clock]);
   return null;
}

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

export interface CanvasViewportProps {
   children?: ReactNode;
   controlsEnabled?: boolean;
   onPointerMissed?: () => void;
   loadingScene?: Scenario;
   debugDpr?: number;
   showDiagnostics?: boolean;
   viewControlsRef?: Ref<CanvasViewControls>;
   inlineLoading?: boolean;
   onLoadingProgress?: (snapshot: LoadingSnapshot) => void;
   onLoadingComplete?: () => void;
   onLoadingFinishing?: () => void;
}

export default function CanvasViewport(props: CanvasViewportProps) {
   const persistent = useContext(PersistentViewportContext);
   const debug = useCanvasDebug();
   const host = useRef<HTMLDivElement>(null);
   useLayoutEffect(() => {
      if (persistent && host.current) persistent.update({ host: host.current, props, debug });
   });
   useLayoutEffect(() => {
      const element = host.current;
      return () => { if (persistent && element) persistent.release(element); };
   }, [persistent]);
   return persistent ? <div ref={host} className="relative h-full w-full" /> : <CanvasViewportRenderer {...props} />;
}

export function CanvasViewportRenderer({ children, controlsEnabled = true, onPointerMissed, loadingScene, debugDpr, showDiagnostics = true, viewControlsRef, inlineLoading, onLoadingProgress, onLoadingComplete, onLoadingFinishing, active = true }: CanvasViewportProps & { active?: boolean }) {
   const [preparedId, setPreparedId] = useState<string | null>(null);
   const sessionId = loadingScene?.id ?? "preview";
   const prepared = preparedId === sessionId;
   const onPrepared = useCallback(() => setPreparedId(sessionId), [sessionId]);
   const [retiredLoadingId, setRetiredLoadingId] = useState<string | null>(null);
   const handleLoadingComplete = useCallback(() => {
      setRetiredLoadingId(sessionId);
      onPrepared();
   }, [sessionId, onPrepared]);
   useEffect(() => {
      if (retiredLoadingId === sessionId) {
         onLoadingFinishing?.();
         onLoadingComplete?.();
      }
   }, [retiredLoadingId, sessionId, onLoadingComplete, onLoadingFinishing]);
   const cameraRef = useRef<OrthographicCamera | null>(null);
   const metricsRef = useRef<ViewportSample | null>(null);
   const [metricsVisible, setMetricsVisible] = useState(true);
   const captureMetrics = useCallback((metrics: ViewportSample) => { metricsRef.current = metrics; }, []);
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
   const showCounter = import.meta.env.VITE_PRODUCTION?.toLowerCase() !== "true" && active && showDiagnostics && prepared && debugDpr === undefined;
   return (
      <CanvasResolutionBoundary requestedDpr={debugDpr ?? debug?.dpr ?? (loadingScene ? optimizationPolicy(loadingScene.optimization?.mode ?? DEFAULT_OPTIMIZATION.mode).dpr : undefined)}>{dpr => <>
         <LoadingSession inline={inlineLoading} onProgress={onLoadingProgress} key={fullScene?.id ?? "preview"} cacheInput={fullScene ? [fullScene, debug, useTerrainTextureQuality.getState().quality, useTerrainTextureTuning.getState()] : undefined} settings={fullScene?.loading} atmosphere={fullScene?.atmosphere} onComplete={handleLoadingComplete} onFinishing={onLoadingFinishing}>
         {showCounter && <FpsCounter cameraRef={cameraRef} initialZoom={INITIAL_ZOOM} metricsRef={metricsRef} onVisibilityChange={setMetricsVisible} />}
         <R3FCanvas frameloop="never" onCreated={({ camera }) => { cameraRef.current = camera as OrthographicCamera; }} onPointerMissed={active ? onPointerMissed : undefined} orthographic shadows="percentage" dpr={dpr} gl={createRenderer} camera={INITIAL_CAMERA}>
            <CappedFrameLoop active={active} />
            {showCounter && metricsVisible && <ViewportMetrics onSample={captureMetrics} />}
            {active && <CanvasCaptureBridge />}
            {retiredLoadingId !== sessionId && <LoadingHologramRenderer />}
            <OrbitControls ref={orbitRef} makeDefault enabled={active && controlsEnabled} />
            <Suspense fallback={null}>{children}{!fullScene && !prepared && <PrepareInitialShaders onReady={onPrepared} />}</Suspense>
         </R3FCanvas>
         </LoadingSession>
      </>}</CanvasResolutionBoundary>
   );
}
