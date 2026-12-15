/* eslint-disable react-hooks/immutability -- R3F owns mutable camera and controls instances. */
//* @type Component
//* @context Canvas
//* @utility Viewport compartido: canvas de React Three Fiber con camara ortografica isometrica y controles de orbita.

import { Suspense, useCallback, useContext, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { Box3, InstancedMesh, Matrix4, Mesh, Raycaster, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget, type Intersection, type Object3D, type OrthographicCamera, type WebGLRendererParameters } from "three";
import { defaultLitterZones } from "../scene/terrain/penLitter";
import { TILE_SIZE } from "../scene/terrain/terrain.types";
import type { Scenario } from "../data/scenarioSchema";
import { useCanvasDebug } from "../development/debug/debugOptions";
import { Canvas as R3FCanvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, useProgress } from "@react-three/drei";
import CanvasCaptureBridge from "./CanvasCaptureBridge";
import { useFarmCameraCapture } from "./canvasCapture";
import FpsCounter, { FpsShortcut } from "./FpsCounter";
import { useFpsVisibility } from "../state/fpsVisibility";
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

export const INITIAL_ZOOM = 80;
// Keep preview framing intact when loading state rerenders the viewport.
const INITIAL_CAMERA = { position: [10, 10, 10] as [number, number, number], zoom: INITIAL_ZOOM, near: 0.1, far: 200 };
const createRenderer = (defaults: WebGLRendererParameters) => limitCanvasRenderer(new WebGLRenderer({ ...defaults, preserveDrawingBuffer: true }));

export interface PointerPickRequest {
   x: number; y: number; sensorsOnly: boolean;
   activate?: boolean;
   activationStamp?: number;
   objectId?: string;
   featherPalette?: "white" | "brown" | "black" | "duck";
   kind: "leaves" | "feathers" | "dots" | "straw" | "corn" | "water" | "sensor" | null;
}

/** Resolve decorative pointer feedback on demand without adding a render loop. */
function ScenarioPointerPicking({ scenario }: { scenario?: Scenario }) {
   const { gl, scene, camera } = useThree();
   useEffect(() => {
      const objects = new Map(scenario?.objects.map(object => [object.id, object]) ?? []);
      const pen = scenario ? defaultLitterZones(scenario) : {};
      const raycaster = new Raycaster(), pointer = new Vector2();
      const personHit = new Vector3();
      const sensorPoint = new Vector3(), sensorMatrix = new Matrix4(), instanceMatrix = new Matrix4();
      let peopleFrame = -1;
      let people: { id: string; bounds: Box3 }[] = [];
      let meshes: Mesh[] = [], sensors: Mesh[] = [], refreshed = -Infinity;
      const objectId = (object: Object3D, instanceId?: number) => {
         if (instanceId !== undefined && object.userData.placementIds?.[instanceId]) return String(object.userData.placementIds[instanceId]);
         for (let parent: Object3D | null = object; parent; parent = parent.parent) {
            if (parent.userData.sceneObjectId) return String(parent.userData.sceneObjectId);
            if (objects.has(parent.name)) return parent.name;
         }
         return undefined;
      };
      const visible = (object: Object3D) => {
         for (let parent: Object3D | null = object; parent; parent = parent.parent) if (!parent.visible) return false;
         return true;
      };
      const pick = (event: Event) => {
         const request = (event as CustomEvent<PointerPickRequest>).detail;
         if (performance.now() - refreshed > 1000) {
            meshes = []; sensors = [];
            scene.traverse(object => {
               if (!(object instanceof Mesh)) return;
               meshes.push(object);
               const id = objectId(object);
               if ((id && objects.get(id)?.object.startsWith("sensor-")) || /sensor/.test(object.name)) sensors.push(object);
            });
            refreshed = performance.now();
         }
         const bounds = gl.domElement.getBoundingClientRect();
         if (!bounds.width || !bounds.height) return;
         // A small screen-space margin keeps thin poles and cabinets easy to target
         // at every zoom level, without enlarging the rendered models.
         let nearbySensor: string | undefined, nearestSensor = Infinity;
         for (const mesh of sensors) {
            if (!visible(mesh)) continue;
            const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            if (!materials.some(material => material.visible && material.opacity >= .2 && material.depthWrite)) continue;
            if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
            const box = mesh.geometry.boundingBox;
            if (!box || box.isEmpty()) continue;
            const count = mesh instanceof InstancedMesh ? mesh.count : 1;
            for (let index = 0; index < count; index++) {
               const id = objectId(mesh, mesh instanceof InstancedMesh ? index : undefined);
               if (mesh instanceof InstancedMesh && (!id || !objects.get(id)?.object.startsWith("sensor-"))) continue;
               sensorMatrix.copy(mesh.matrixWorld);
               if (mesh instanceof InstancedMesh) { mesh.getMatrixAt(index, instanceMatrix); sensorMatrix.multiply(instanceMatrix); }
               let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
               for (let corner = 0; corner < 8; corner++) {
                  sensorPoint.set(corner & 1 ? box.max.x : box.min.x, corner & 2 ? box.max.y : box.min.y, corner & 4 ? box.max.z : box.min.z).applyMatrix4(sensorMatrix).project(camera);
                  const x = bounds.left + (sensorPoint.x + 1) * bounds.width / 2, y = bounds.top + (1 - sensorPoint.y) * bounds.height / 2;
                  left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
               }
               const distance = Math.hypot(Math.max(left - request.x, 0, request.x - right), Math.max(top - request.y, 0, request.y - bottom));
               if (distance <= 8 && distance < nearestSensor) { nearbySensor = id ?? mesh.uuid; nearestSensor = distance; }
            }
         }
         if (nearbySensor) { request.kind = "sensor"; request.objectId = nearbySensor; return; }
         if (request.sensorsOnly) return;
         pointer.set((request.x - bounds.left) / bounds.width * 2 - 1, -(request.y - bounds.top) / bounds.height * 2 + 1);
         raycaster.setFromCamera(pointer, camera);
         const hits: Intersection[] = [];
         for (const mesh of (request.sensorsOnly ? sensors : meshes).filter(visible)) {
            // Drei routes instance events through virtual children. Pick the actual
            // instance matrices here so decorative feedback and gate actions share a hit.
            if (mesh instanceof InstancedMesh && mesh.userData.placementIds) InstancedMesh.prototype.raycast.call(mesh, raycaster, hits);
            else mesh.raycast(raycaster, hits);
         }
         hits.sort((a, b) => a.distance - b.distance);
         if (!request.sensorsOnly) {
            // Animated skin bounds can lag the pose used by triangle raycasts.
            // Use the current deformed silhouette bounds for the human's hit area.
            let personId: string | undefined;
            let nearest = hits.find(hit => {
               const mesh = hit.object as Mesh;
               const material = Array.isArray(mesh.material) ? mesh.material[hit.face?.materialIndex ?? 0] : mesh.material;
               return material?.visible && material.opacity >= .1;
            })?.distance ?? Infinity;
            if (peopleFrame !== gl.info.render.frame) {
               people = [];
               scene.traverse(object => {
                  const id = object.userData.sceneObjectId as string | undefined;
                  if (id && objects.get(id)?.object === "farmer" && visible(object)) people.push({ id, bounds: new Box3().setFromObject(object, true) });
               });
               peopleFrame = gl.info.render.frame;
            }
            for (const { id, bounds } of people) {
               if (!raycaster.ray.intersectBox(bounds, personHit)) continue;
               const distance = raycaster.ray.origin.distanceTo(personHit);
               if (distance < nearest) { nearest = distance; personId = id; }
            }
            if (personId) { request.kind = "dots"; request.objectId = personId; return; }
         }
         for (const hit of hits) {
            const mesh = hit.object as Mesh;
            const material = Array.isArray(mesh.material) ? mesh.material[hit.face?.materialIndex ?? 0] : mesh.material;
            if (!material?.visible || material.opacity < .1 || mesh.userData.labEdge) continue;
            const id = objectId(mesh, hit.instanceId), object = id ? objects.get(id) : undefined;
            request.objectId = id;
            const names: string[] = [];
            for (let parent: Object3D | null = mesh; parent; parent = parent.parent) names.push(parent.name);
            const name = names.join(" ").toLowerCase();
            if (object?.object.startsWith("sensor-") || /sensor/.test(name)) request.kind = "sensor";
            else if (request.sensorsOnly) continue;
            else if (object?.object === "chicken" || object?.object === "duck") {
               request.kind = "feathers";
               request.featherPalette = object.object === "duck" ? "duck" : object.variant === "black" ? "black" : object.variant === "brown" || object.variant === "rooster" ? "brown" : "white";
               if (request.activate) {
                  for (let parent: Object3D | null = mesh; parent; parent = parent.parent) {
                     if (typeof parent.userData.requestBirdHop === "function") { parent.userData.requestBirdHop(hit.point, request.activationStamp); break; }
                  }
               }
            }
            else if (object?.object === "farmer") request.kind = "dots";
            else if (object?.object === "enclosure" && object.variant?.includes("gate")) {
               request.kind = "dots";
               if (request.activate) {
                  for (let parent: Object3D | null = mesh; parent; parent = parent.parent) {
                     if (typeof parent.userData.requestGateToggle === "function") { parent.userData.requestGateToggle(id, request.activationStamp); break; }
                  }
               }
            }
            else if (object?.object === "supply-system") request.kind = object.variant === "corn" ? "corn" : "water";
            else if (material.userData.textureGroup === "water" || /water|puddle/.test(name)) request.kind = "water";
            else if (material.userData.corralPaint === "floor" || /corral-board-floor|litter|straw/.test(name)) request.kind = "straw";
            else if (object && ["rock", "tree", "round-leaf", "long-leaf", "flowers"].includes(object.object)) request.kind = "leaves";
            else {
               const key = `${Math.round(hit.point.x / TILE_SIZE)},${Math.round(hit.point.z / TILE_SIZE)}`;
               request.kind = pen[key] ? "straw" : /terrain|rock|grass|ground/.test(name) ? "leaves" : "dots";
            }
            break;
         }
      };
      gl.domElement.addEventListener("canvas:pointer-pick", pick);
      return () => gl.domElement.removeEventListener("canvas:pointer-pick", pick);
   }, [gl, scene, camera, scenario]);
   return null;
}

/** Pause the prepared background unless the camera panel needs live frames. */
export function CappedFrameLoop({ active, background = false, prepared = false, onFrameRendered }: { active: boolean; background?: boolean; prepared?: boolean; onFrameRendered?: (canvas: HTMLCanvasElement) => void }) {
   const advance = useThree(state => state.advance);
   const clock = useThree(state => state.clock);
   const gl = useThree(state => state.gl);
   const size = useThree(state => state.size);
   const dpr = useThree(state => state.viewport.dpr);
   const cameraRequested = useFarmCameraCapture(state => state.request !== null);
   const canPause = background && prepared && !cameraRequested;
   useEffect(() => {
      if (!active) return;
      const interval = 1000 / 60;
      // Browser timestamps and nominal 60 Hz refresh intervals can differ by a fraction of a millisecond.
      const tolerance = prepared ? 1 : 0.000001;
      let request = 0;
      let finalFrames = 0;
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
         if (prepared && delta >= interval - tolerance) {
            // At this cadence the browser already limits the rate. Don't skip a refresh.
            budget = 0;
         } else {
            if (budget + tolerance < interval) return;
            // Keep the phase on faster displays, including the debt of an early frame.
            budget = prepared ? (budget - interval) % interval : (budget + tolerance) % interval;
         }
         // A mounted but disabled composer leaves autoClear off. The direct
         // render still needs a fresh color and depth buffer on every frame.
         const autoClear = gl.autoClear;
         try {
            gl.autoClear = true;
            advance(elapsed, true);
         } finally { gl.autoClear = autoClear; }
         onFrameRendered?.(gl.domElement);
         if (canPause && ++finalFrames >= 2) {
            cancelAnimationFrame(request);
            request = 0;
            gl.domElement.dataset.renderState = "paused";
         }
      };
      const refresh = () => {
         if (!canPause || request) return;
         finalFrames = 0;
         previous = performance.now();
         gl.domElement.dataset.renderState = "settling";
         request = requestAnimationFrame(frame);
      };
      gl.domElement.dataset.renderState = canPause ? "settling" : background ? "background" : "running";
      request = requestAnimationFrame(frame);
      gl.domElement.addEventListener("canvas:refresh", refresh);
      return () => { cancelAnimationFrame(request); gl.domElement.removeEventListener("canvas:refresh", refresh); };
   }, [active, advance, clock, gl, background, canPause, prepared, size, dpr, onFrameRendered]);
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
   background?: boolean;
   initialZoomPercent?: number;
   controlsEnabled?: boolean;
   restoreAutomaticCamera?: boolean;
   cameraScope?: string;
   onPointerMissed?: () => void;
   loadingScene?: Scenario;
   debugDpr?: number;
   showDiagnostics?: boolean;
   viewControlsRef?: Ref<CanvasViewControls>;
   inlineLoading?: boolean;
   loadingLabel?: string;
   loadingAccent?: string;
   onLoadingProgress?: (snapshot: LoadingSnapshot) => void;
   onLoadingComplete?: () => void;
   onLoadingFinishing?: () => void;
   onFrameRendered?: (canvas: HTMLCanvasElement) => void;
   measureUnscaled?: boolean;
}

type CameraReturn = { eye: Vector3; target: Vector3; zoom: number; returning: boolean; elapsed: number };

function AutomaticCameraReturn({ state }: { state: React.RefObject<CameraReturn | null> }) {
   const { camera, controls } = useThree();
   useFrame((_, delta) => {
      const shot = state.current, orbit = controls as OrbitControlsImpl | null;
      if (!shot?.returning || !orbit || !("zoom" in camera)) return;
      shot.elapsed += delta;
      const blend = 1 - Math.exp(-Math.min(delta, .1) * 12);
      camera.position.lerp(shot.eye, blend);
      orbit.target.lerp(shot.target, blend);
      const ortho = camera as OrthographicCamera;
      ortho.zoom += (shot.zoom - ortho.zoom) * blend;
      ortho.updateProjectionMatrix();
      orbit.update();
      if (shot.elapsed >= .6 || (camera.position.distanceToSquared(shot.eye) < .0001 && orbit.target.distanceToSquared(shot.target) < .0001 && Math.abs(ortho.zoom - shot.zoom) < .01)) state.current = null;
   });
   return null;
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

export function CanvasViewportRenderer({ children, background = false, initialZoomPercent, controlsEnabled = true, restoreAutomaticCamera = false, cameraScope, onPointerMissed, loadingScene, debugDpr, showDiagnostics = true, viewControlsRef, inlineLoading, loadingLabel, loadingAccent, onLoadingProgress, onLoadingComplete, onLoadingFinishing, onFrameRendered, measureUnscaled, active = true }: CanvasViewportProps & { active?: boolean }) {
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
   const canvasRef = useRef<HTMLCanvasElement | null>(null);
   const metricsRef = useRef<ViewportSample | null>(null);
   const metricsVisible = useFpsVisibility(state => state.visible);
   const captureMetrics = useCallback((metrics: ViewportSample) => { metricsRef.current = metrics; }, []);
   const orbitRef = useRef<OrbitControlsImpl | null>(null);
   const cameraReturn = useRef<CameraReturn | null>(null);
   const beginCameraReturn = useCallback(() => {
      const camera = cameraRef.current, orbit = orbitRef.current;
      if (!restoreAutomaticCamera || !camera || !orbit) return;
      if (!cameraReturn.current) cameraReturn.current = { eye: camera.position.clone(), target: orbit.target.clone(), zoom: camera.zoom, returning: false, elapsed: 0 };
      cameraReturn.current.returning = false;
      cameraReturn.current.elapsed = 0;
   }, [restoreAutomaticCamera]);
   const finishCameraReturn = useCallback(() => { if (cameraReturn.current) cameraReturn.current.returning = true; }, []);
   useLayoutEffect(() => { cameraReturn.current = null; }, [cameraScope, restoreAutomaticCamera]);
   useEffect(() => {
      if (!prepared) return;
      if (initialZoomPercent !== undefined && cameraRef.current) {
         cameraRef.current.zoom = INITIAL_ZOOM * initialZoomPercent / 100;
         cameraRef.current.updateProjectionMatrix();
         orbitRef.current?.update();
         canvasRef.current?.dispatchEvent(new Event("canvas:refresh"));
      }
      orbitRef.current?.saveState();
   }, [prepared, initialZoomPercent]);
   useImperativeHandle(viewControlsRef, () => ({
      zoom: factor => {
         const camera = cameraRef.current;
         if (!camera || !controlsEnabled) return;
         beginCameraReturn();
         camera.zoom = Math.max(5, Math.min(600, camera.zoom * factor));
         camera.updateProjectionMatrix();
         orbitRef.current?.update();
         canvasRef.current?.dispatchEvent(new Event("canvas:refresh"));
         finishCameraReturn();
      },
      reset: () => {
         if (!controlsEnabled) return;
         beginCameraReturn();
         orbitRef.current?.reset();
         canvasRef.current?.dispatchEvent(new Event("canvas:refresh"));
         finishCameraReturn();
      },
   }), [controlsEnabled, beginCameraReturn, finishCameraReturn]);
   const debug = useCanvasDebug();
   const fullScene = loadingScene;
   const paused = background && prepared;
   const diagnosticsEnabled = import.meta.env.VITE_PRODUCTION?.toLowerCase() !== "true" && active && showDiagnostics && debugDpr === undefined;
   const showCounter = diagnosticsEnabled && metricsVisible && prepared && !paused;
   return (
      <CanvasResolutionBoundary requestedDpr={debugDpr ?? debug?.dpr ?? (loadingScene ? optimizationPolicy(loadingScene.optimization?.mode ?? DEFAULT_OPTIMIZATION.mode).dpr : undefined)}>{dpr => <>
         <LoadingSession inline={inlineLoading} label={loadingLabel} accent={loadingAccent} onProgress={onLoadingProgress} key={sessionId} cacheInput={fullScene ? [fullScene, debug, useTerrainTextureQuality.getState().quality, useTerrainTextureTuning.getState()] : undefined} settings={fullScene?.loading} atmosphere={fullScene?.atmosphere} onComplete={handleLoadingComplete} onFinishing={onLoadingFinishing}>
         {diagnosticsEnabled && <FpsShortcut />}
         {showCounter && <FpsCounter cameraRef={cameraRef} initialZoom={INITIAL_ZOOM} metricsRef={metricsRef} />}
         <R3FCanvas style={!debug?.hideLoadingInterface && loadingLabel && !prepared ? { visibility: "hidden" } : undefined} frameloop="never" resize={measureUnscaled ? { offsetSize: true } : undefined} onCreated={({ camera, gl }) => { cameraRef.current = camera as OrthographicCamera; canvasRef.current = gl.domElement; }} onPointerMissed={active ? onPointerMissed : undefined} orthographic shadows="percentage" dpr={dpr} gl={createRenderer} camera={INITIAL_CAMERA}>
            <CappedFrameLoop active={active} background={background} prepared={prepared} onFrameRendered={onFrameRendered} />
            {active && !background && <ScenarioPointerPicking scenario={loadingScene} />}
            {showCounter && <ViewportMetrics onSample={captureMetrics} />}
            {active && <CanvasCaptureBridge />}
            {retiredLoadingId !== sessionId && <LoadingHologramRenderer />}
            <OrbitControls ref={orbitRef} makeDefault enabled={active && !background && controlsEnabled} onStart={beginCameraReturn} onEnd={finishCameraReturn} />
            <Suspense fallback={null}>{children}{!fullScene && !prepared && <PrepareInitialShaders onReady={onPrepared} />}</Suspense>
            <AutomaticCameraReturn state={cameraReturn} />
         </R3FCanvas>
         </LoadingSession>
      </>}</CanvasResolutionBoundary>
   );
}
