import { Component, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useProgress } from "@react-three/drei";
import { Group, Material, Mesh, Texture, WebGLRenderTarget, NoToneMapping } from "three";
import { PreparationContext, useLoadingSession } from "./loadingContext";
import { LOADING_LABELS, loadingProgress, type LoadingStage } from "./loadingPolicy";
import LoadingPoints from "./LoadingPoints";
import { surfacePoints } from "./loadingSurface";

export interface LoadingPart { id: string; stage: LoadingStage; node: ReactNode; preview: Float32Array }
const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
let textureQueue = Promise.resolve();
function uploadInNextTurn(upload: () => void) {
   const next = textureQueue.then(async () => { upload(); await frame(); });
   textureQueue = next.catch(() => undefined);
   return next;
}

class PartBoundary extends Component<{ children: ReactNode; onError: (error: string) => void }, { failed: boolean }> {
   state = { failed: false };
   static getDerivedStateFromError() { return { failed: true }; }
   componentDidCatch(error: Error) { this.props.onError(error.message); }
   render() { return this.state.failed ? null : this.props.children; }
}

function PreparePart({ group, onPrepared, onProgress, onPoints, onError, pointLimit, warmMaterials }: {
   group: React.RefObject<Group | null>; onPrepared: () => void; onProgress: (value: number) => void;
   onPoints: (points: Float32Array) => void; onError: (error: string) => void; pointLimit: number;
   warmMaterials: React.RefObject<Material[]>;
}) {
   const { gl, scene, camera } = useThree();
   useEffect(() => {
      if (!group.current) return;
      let cancelled = false;
      const root = group.current;
      const prepare = async () => {
         // Loader completion precedes React's nested Suspense commits. Wait for a stable
         // attached tree, including cached assets that never toggle global loading.
         let previous = -1, stable = 0;
         const deadline = performance.now() + 90000;
         for (let attempt = 0; stable < 2; attempt++) {
            await frame();
            if (cancelled) return;
            if (performance.now() > deadline) throw new Error("La carga está tardando demasiado. Reintenta el escenario.");
            if (useProgress.getState().errors.length) throw new Error("No se pudo descargar un recurso del escenario.");
            if (useProgress.getState().active) { stable = 0; continue; }
            let count = 0; root.traverse(object => { if (object instanceof Mesh) count++; });
            stable = count === previous && (count > 0 || attempt > 8) ? stable + 1 : 0;
            previous = count;
         }
         if (cancelled) return;
         // Apply the existing appearance wrappers before compiling either output variant.
         // Their periodic late-asset sweep would otherwise replace freshly warmed materials.
         root.traverse(object => { object.userData.prepareLoadingAppearance?.(); });
         const sampled = surfacePoints(root, pointLimit);
         if (sampled.length) onPoints(sampled);
         const meshes: Mesh[] = [], textures = new Set<Texture>(), preparations: Array<() => Promise<void>> = [];
         let prepareScene = false;
         root.traverse(object => {
            if (object.userData.prepareLoadingScene) prepareScene = true;
            if (typeof object.userData.prepareLoading === "function") preparations.push(object.userData.prepareLoading);
            if (!(object instanceof Mesh)) return;
            meshes.push(object);
            for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
               for (const value of Object.values(material)) if (value instanceof Texture) textures.add(value);
            }
         });
         if (prepareScene) scene.traverseVisible(object => { if (object instanceof Mesh && !meshes.includes(object)) meshes.push(object); });
         const target = new WebGLRenderTarget(1, 1), programs: Promise<unknown>[] = [];
         try {
            let submitted = performance.now();
            for (let i = 0; i < meshes.length; i++) {
               if (cancelled) return;
               const previous = gl.getRenderTarget();
               // Rendering another part changes Material.currentProgram. Use private material
               // handles so compileAsync keeps polling the intended linear-output program.
               const proxy = meshes[i].clone(false);
               const cloneMaterial = (material: Material) => {
                  const copy = material.clone(); copy.onBeforeCompile = material.onBeforeCompile;
                  copy.customProgramCacheKey = material.customProgramCacheKey;
                  warmMaterials.current.push(copy); return copy;
               };
               proxy.material = Array.isArray(meshes[i].material) ? (meshes[i].material as Material[]).map(cloneMaterial) : cloneMaterial(meshes[i].material as Material);
               try {
                  programs.push(gl.compileAsync(proxy, camera, scene));
                  gl.setRenderTarget(target);
                  programs.push(gl.compileAsync(proxy, camera, scene));
               } finally { gl.setRenderTarget(previous); }
               onProgress(.1 + .4 * (i + 1) / Math.max(1, meshes.length));
               if (performance.now() - submitted > 4 || i === meshes.length - 1) { await frame(); submitted = performance.now(); }
            }
            await Promise.all(programs);
            // Retain warmed variants on the real materials, including idle weather meshes
            // that deliberately do not draw. Releasing the temporary handles is then safe.
            for (const mesh of meshes) {
               if (cancelled) return;
               const previous = gl.getRenderTarget();
               try {
                  void gl.compileAsync(mesh, camera, scene);
                  gl.setRenderTarget(target); void gl.compileAsync(mesh, camera, scene);
               } finally { gl.setRenderTarget(previous); }
            }
         } finally { target.dispose(); }
         let uploaded = 0;
         for (const texture of textures) {
            if (cancelled) return;
            if (texture.userData.loadError) throw new Error(String(texture.userData.loadError));
            await uploadInNextTurn(() => { if (!cancelled) gl.initTexture(texture); });
            onProgress(.5 + .4 * ++uploaded / textures.size);
            await frame();
         }
         for (const preparation of preparations) { if (cancelled) return; await preparation(); }
         if (!cancelled) onPrepared();
      };
      void prepare().catch(error => { if (!cancelled) onError(error instanceof Error ? error.message : String(error)); });
      return () => { cancelled = true; };
   }, [gl, scene, camera, group, onPrepared, onProgress, onPoints, onError, pointLimit, warmMaterials]);
   return null;
}

function ScenePart({ part, active, preload = false, complete, onDone, onProgress, onError, pointLimit, color, pointSize, earliestReveal }: {
   part: LoadingPart; active: boolean; preload?: boolean; complete: boolean; onDone: () => void; onProgress: (value: number) => void;
   onError: (error: string) => void; pointLimit: number; color: string; pointSize: number; earliestReveal: number;
}) {
   const group = useRef<Group>(null), rendered = useRef(0);
   const warmMaterials = useRef<Material[]>([]);
   useEffect(() => () => { warmMaterials.current.forEach(material => material.dispose()); warmMaterials.current = []; }, []);
   const [prepared, setPrepared] = useState(false), [points, setPoints] = useState(part.preview);
   const markPrepared = useCallback(() => setPrepared(true), []);
   const callbacks = useRef({ active, onProgress, onError });
   useLayoutEffect(() => { callbacks.current = { active, onProgress, onError }; }, [active, onProgress, onError]);
   const reportProgress = useCallback((value: number) => { if (callbacks.current.active) callbacks.current.onProgress(value); }, []);
   const reportError = useCallback((error: string) => callbacks.current.onError(error), []);
   // Count real rendered frames after preparation, rather than completing from a timer alone.
   useFrame(() => {
      if (!active || !prepared || performance.now() < earliestReveal) return;
      if (group.current) group.current.visible = true;
      if (++rendered.current === 3) {
         warmMaterials.current.forEach(material => material.dispose()); warmMaterials.current = [];
         onDone();
      }
   });
   return <>
      {active && pointLimit > 0 && <LoadingPoints positions={points.length / 3 > pointLimit ? points.slice(0, pointLimit * 3) : points} color={color} size={pointSize} />}
      <group ref={group} name={`loading-part:${part.id}`} visible={complete}>
         <PreparationContext.Provider value={!complete && (!active || !prepared)}><PartBoundary onError={reportError}><Suspense fallback={null}>{part.node}
            {(active || preload) && !prepared && <PreparePart group={group} onPrepared={markPrepared} onProgress={reportProgress} onPoints={setPoints} onError={reportError} pointLimit={pointLimit} warmMaterials={warmMaterials} />}
         </Suspense></PartBoundary></PreparationContext.Provider>
      </group>
   </>;
}

/** Completed parts stay mounted; only the next small part is constructed and prepared. */
export default function ProgressiveScene({ parts, postprocessing = false }: { parts: LoadingPart[]; postprocessing?: boolean }) {
   const session = useLoadingSession();
   const { gl } = useThree();
   const [completed, setCompleted] = useState(0), [started] = useState(() => performance.now());
   const settings = session?.settings;
   const [initialParts] = useState(parts);
   const [progressive] = useState(settings?.enabled !== false);
   const loadingParts = useMemo(() => !progressive
      ? [{ id: "all", stage: "terrain" as const, preview: new Float32Array(), node: <>{initialParts.map(part => <group key={part.id}>{part.node}</group>)}</> }]
      : initialParts, [progressive, initialParts]);
   const done = completed >= loadingParts.length;
   const current = loadingParts[completed];
   const report = session?.report;
   const failed = useRef(false);
   const progress = useCallback((value: number) => report?.({ progress: loadingProgress(completed, loadingParts.length, value), label: LOADING_LABELS[current?.stage ?? "terrain"], complete: false }), [report, completed, loadingParts.length, current?.stage]);
   const error = useCallback((message: string) => { failed.current = true; report?.({ progress: loadingProgress(completed, loadingParts.length), label: LOADING_LABELS[current?.stage ?? "terrain"], complete: false, error: message }); }, [report, completed, loadingParts.length, current?.stage]);
   const advance = useCallback(() => { if (!failed.current) setCompleted(value => value + 1); }, []);
   useEffect(() => {
      report?.({ progress: loadingProgress(completed, loadingParts.length), label: done ? "Escenario listo" : LOADING_LABELS[current.stage], complete: done });
   }, [report, completed, loadingParts.length, done, current]);
   useEffect(() => {
      if (!postprocessing || !session) return;
      const previous = gl.toneMapping;
      // eslint-disable-next-line react-hooks/immutability -- Match the composer's renderer state before preparing its materials.
      gl.toneMapping = NoToneMapping;
      return () => { gl.toneMapping = previous; };
   }, [gl, postprocessing, session]);
   if (!session) return <>{parts.map(part => <group key={part.id}>{part.node}</group>)}</>;
   // Keep part instances stable when editing after loading; never remount the finished scene.
   const nodes = done ? (progressive ? parts : [{ ...loadingParts[0], node: <>{parts.map(part => <group key={part.id}>{part.node}</group>)}</> }]) : loadingParts;
   return <>{nodes.map((part, index) => (done || index <= completed + 1) && <ScenePart key={part.id} part={part} active={!done && index === completed} preload={!done && index === completed + 1} complete={done || index < completed}
      onDone={advance} onProgress={progress} onError={error}
      pointLimit={settings?.enabled && settings.points && settings.stages[part.stage] ? settings.maxPoints : 0}
      color={settings?.color ?? "#bdeaff"} pointSize={settings?.pointSize ?? 2}
      earliestReveal={started + (settings?.enabled && settings.stages[part.stage] ? settings.targetSeconds * 1000 * (index + 1) / loadingParts.length : 0)} />)}</>;
}
