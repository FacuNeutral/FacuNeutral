import { Component, Suspense, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useProgress } from "@react-three/drei";
import { Group, Material, Mesh, Texture, WebGLRenderTarget, NoToneMapping } from "three";
import { useCanvasDebug } from "../development/debug/debugOptions";
import { PendingSceneAssets, PreparationContext, useLoadingSession } from "./loadingContext";
import { DEFAULT_LOADING, LOADING_LABELS, LOADING_STAGES, loadingProgress, type LoadingStage } from "./loadingPolicy";
import LoadingPoints from "./LoadingPoints";
import { surfacePoints } from "./loadingSurface";
import { prepareRestoredScene } from "./prepareEffects";

export interface LoadingPart { id: string; stage: LoadingStage; node: ReactNode; preview: Float32Array }
const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
let textureQueue = Promise.resolve();
function queueTextureUpload(upload: () => Promise<void>) {
   const next = textureQueue.then(upload);
   textureQueue = next.catch(() => undefined);
   return next;
}

export class ScenePreparationBoundary extends Component<{ children: ReactNode; onError: (error: string) => void }, { failed: boolean }> {
   state = { failed: false };
   static getDerivedStateFromError() { return { failed: true }; }
   componentDidCatch(error: Error) { this.props.onError(error.message); }
   render() { return this.state.failed ? null : this.props.children; }
}

function PreparePart({ group, onPrepared, onProgress, onPoints, onError, pointLimit, warmMaterials, restoring }: {
   group: React.RefObject<Group | null>; onPrepared: () => void; onProgress: (value: number) => void;
   onPoints: (points: Float32Array) => void; onError: (error: string) => void; pointLimit: number;
   warmMaterials: React.RefObject<Material[]>;
   restoring: boolean;
}) {
   const { gl, scene, camera } = useThree();
   const pendingAssets = useContext(PendingSceneAssets);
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
            if (pendingAssets?.size || useProgress.getState().active) { stable = 0; continue; }
            let count = 0; root.traverse(object => { if (object instanceof Mesh) count++; });
            stable = count === previous && (count > 0 || attempt > 8) ? stable + 1 : 0;
            previous = count;
         }
         if (cancelled) return;
         // Apply the existing appearance wrappers before compiling either output variant.
         // Their periodic late-asset sweep would otherwise replace freshly warmed materials.
         root.traverse(object => { object.userData.prepareLoadingAppearance?.(); });
         const sampled = pointLimit > 0 ? surfacePoints(root, pointLimit) : new Float32Array();
         if (sampled.length) onPoints(sampled);
         const meshes: Mesh[] = [], textures = new Set<Texture>(), preparations: Array<() => Promise<void>> = [];
         let prepareScene = false;
         root.traverse(object => {
            // Revealing a part's lights changes the program key of existing scene materials too.
            if ("isLight" in object && object.isLight) prepareScene = true;
            if (object.userData.prepareLoadingScene) prepareScene = true;
            if (typeof object.userData.prepareLoading === "function") preparations.push(object.userData.prepareLoading);
            if (!(object instanceof Mesh)) return;
            meshes.push(object);
            for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
               for (const value of Object.values(material)) if (value instanceof Texture) textures.add(value);
            }
         });
         if (prepareScene) scene.traverseVisible(object => { if (object instanceof Mesh && !meshes.includes(object)) meshes.push(object); });
         if (restoring) {
            await prepareRestoredScene(gl, scene, camera, root);
            if (cancelled) return;
            onProgress(.5);
         } else {
            const target = new WebGLRenderTarget(1, 1), programs: Promise<unknown>[] = [];
            try {
               let submitted = performance.now();
               for (let i = 0; i < meshes.length; i++) {
                  if (cancelled) return;
                  const previous = gl.getRenderTarget();
                  // Rendering another part changes Material.currentProgram. Use private material
                  // handles so compileAsync keeps polling the intended linear-output program.
                  const cloneMaterial = (material: Material) => {
                     const copy = material.clone(); copy.onBeforeCompile = material.onBeforeCompile;
                     copy.customProgramCacheKey = material.customProgramCacheKey;
                     warmMaterials.current.push(copy); return copy;
                  };
                  const proxy = () => {
                     const mesh = meshes[i].clone(false);
                     mesh.material = Array.isArray(meshes[i].material) ? (meshes[i].material as Material[]).map(cloneMaterial) : cloneMaterial(meshes[i].material as Material);
                     return mesh;
                  };
                  try {
                     const visible = root.visible;
                     root.visible = true;
                     try {
                        // Each output needs its own handles: compileAsync polls currentProgram.
                        // Sharing handles makes both promises wait only for the last variant.
                        programs.push(gl.compileAsync(proxy(), camera, scene));
                        gl.setRenderTarget(target);
                        programs.push(gl.compileAsync(proxy(), camera, scene));
                     } finally { root.visible = visible; }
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
                  const visible = root.visible;
                  try {
                     root.visible = true;
                     void gl.compileAsync(mesh, camera, scene);
                     gl.setRenderTarget(target); void gl.compileAsync(mesh, camera, scene);
                  } finally { gl.setRenderTarget(previous); root.visible = visible; }
               }
            } finally { target.dispose(); }
         }
         let uploaded = 0, uploadStarted = performance.now();
         for (const texture of textures) {
            if (cancelled) return;
            if (texture.userData.loadError) throw new Error(String(texture.userData.loadError));
            await queueTextureUpload(async () => {
               if (cancelled) return;
               gl.initTexture(texture);
               if (!restoring || performance.now() - uploadStarted >= 4) {
                  await frame();
                  uploadStarted = performance.now();
               }
            });
            onProgress(.5 + .4 * ++uploaded / textures.size);
            if (!restoring) await frame();
         }
         for (const preparation of preparations) { if (cancelled) return; await preparation(); }
         if (!cancelled) onPrepared();
      };
      void prepare().catch(error => { if (!cancelled) onError(error instanceof Error ? error.message : String(error)); });
      return () => { cancelled = true; };
   }, [gl, scene, camera, group, onPrepared, onProgress, onPoints, onError, pointLimit, warmMaterials, restoring, pendingAssets]);
   return null;
}

function ScenePart({ part, active, preload = false, complete, onDone, onProgress, onError, pointLimit, color, pointSize, revealSeconds, earliestReveal, restoring, raw }: {
   part: LoadingPart; active: boolean; preload?: boolean; complete: boolean; onDone: () => void; onProgress: (value: number) => void;
   onError: (error: string) => void; pointLimit: number; color: string; pointSize: number; revealSeconds: number; earliestReveal: number;
   restoring: boolean;
   raw: boolean;
}) {
   const group = useRef<Group>(null), rendered = useRef(0);
   const [pendingAssets] = useState(() => new Set<object>());
   const warmMaterials = useRef<Material[]>([]);
   useEffect(() => () => { warmMaterials.current.forEach(material => material.dispose()); warmMaterials.current = []; }, []);
   const [prepared, setPrepared] = useState(false), [revealed, setRevealed] = useState(false), [points, setPoints] = useState(part.preview);
   const animationFinished = useRef(false);
   const markAnimationFinished = useCallback(() => { animationFinished.current = true; }, []);
   const updatePoints = useCallback((value: Float32Array) => {
      animationFinished.current = false;
      setPoints(value);
   }, []);
   const showPreview = pointLimit > 0 && points.length > 0;
   const previewPoints = useMemo(() => points.length / 3 > pointLimit ? points.slice(0, pointLimit * 3) : points, [points, pointLimit]);
   const markPrepared = useCallback(() => setPrepared(true), []);
   const callbacks = useRef({ active, onProgress, onError });
   useLayoutEffect(() => { callbacks.current = { active, onProgress, onError }; }, [active, onProgress, onError]);
   const reportProgress = useCallback((value: number) => { if (callbacks.current.active) callbacks.current.onProgress(value); }, []);
   const reportError = useCallback((error: string) => callbacks.current.onError(error), []);
   // Count real rendered frames after preparation, rather than completing from a timer alone.
   useFrame(() => {
      if (!active || !prepared || performance.now() < earliestReveal) return;
      if (showPreview && revealSeconds > 0 && !animationFinished.current) return;
      if (group.current) group.current.visible = true;
      if (!revealed) setRevealed(true);
      if (++rendered.current === 3) {
         warmMaterials.current.forEach(material => material.dispose()); warmMaterials.current = [];
         onDone();
      }
   });
   return <>
      {active && !revealed && showPreview && <LoadingPoints positions={previewPoints} color={color} size={pointSize} revealSeconds={revealSeconds} onRevealComplete={markAnimationFinished} />}
      <group ref={group} name={`loading-part:${part.id}`} visible={raw || complete}>
         <PendingSceneAssets.Provider value={pendingAssets}><PreparationContext.Provider value={!complete && (!active || !prepared)}><ScenePreparationBoundary onError={reportError}><Suspense fallback={null}>{part.node}
            {(active || preload) && !prepared && <PreparePart group={group} onPrepared={markPrepared} onProgress={reportProgress} onPoints={updatePoints} onError={reportError} pointLimit={pointLimit} warmMaterials={warmMaterials} restoring={restoring} />}
         </Suspense></ScenePreparationBoundary></PreparationContext.Provider></PendingSceneAssets.Provider>
      </group>
   </>;
}

/** Completed parts stay mounted; only the next small part is constructed and prepared. */
export default function ProgressiveScene({ parts, postprocessing = false }: { parts: LoadingPart[]; postprocessing?: boolean }) {
   const session = useLoadingSession();
   const raw = useCanvasDebug()?.hideLoadingInterface === true;
   const { gl } = useThree();
   const [completed, setCompleted] = useState(0), [started] = useState(() => performance.now());
   const settings = session?.settings;
   const cached = session?.cached;
   const [initialParts] = useState(parts);
   // A restored scene or a scene with construction disabled mounts as one unit.
   const [progressive] = useState(!cached && settings?.enabled !== false);
   const loadingParts = useMemo(() => !progressive
      ? [{ id: "all", stage: "terrain" as const, preview: new Float32Array(), node: <>{initialParts.map(part => <group key={part.id}>{part.node}</group>)}</> }]
      : initialParts, [progressive, initialParts]);
   const done = completed >= loadingParts.length;
   const current = loadingParts[completed];
   const report = session?.report;
   const tasks = useMemo(() => LOADING_STAGES.filter(stage => initialParts.some(part => part.stage === stage)).map(stage => {
      const indices = loadingParts.flatMap((part, index) => part.stage === stage ? [index] : []);
      const state = done || (progressive && indices.every(index => index < completed)) ? "complete" as const
         : !progressive || indices.includes(completed) ? "active" as const : "pending" as const;
      return { id: stage, label: LOADING_LABELS[stage], state };
   }), [initialParts, loadingParts, done, progressive, completed]);
   const failed = useRef(false);
   const progress = useCallback((value: number) => report?.({ progress: loadingProgress(completed, loadingParts.length, value), label: LOADING_LABELS[current?.stage ?? "terrain"], complete: false, tasks }), [report, completed, loadingParts.length, current?.stage, tasks]);
   const error = useCallback((message: string) => { failed.current = true; report?.({ progress: loadingProgress(completed, loadingParts.length), label: LOADING_LABELS[current?.stage ?? "terrain"], complete: false, error: message, tasks }); }, [report, completed, loadingParts.length, current?.stage, tasks]);
   const advance = useCallback(() => { if (!failed.current) setCompleted(value => value + 1); }, []);
   useEffect(() => {
      report?.({ progress: loadingProgress(completed, loadingParts.length), label: done ? "Escenario listo" : LOADING_LABELS[current.stage], complete: done, tasks });
   }, [report, completed, loadingParts.length, done, current, tasks]);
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
      onDone={advance} onProgress={progress} onError={error} restoring={!progressive} raw={raw}
      pointLimit={!raw && !cached && settings?.enabled && settings.points && part.stage !== "atmosphere" && settings.stages[part.stage] ? settings.maxPoints : 0}
      color={settings?.color ?? DEFAULT_LOADING.color} pointSize={settings?.pointSize ?? 2} revealSeconds={settings?.revealSeconds ?? 2}
      earliestReveal={started + (!raw && !cached && settings?.enabled && settings.stages[part.stage] ? settings.targetSeconds * 1000 * (index + 1) / loadingParts.length : 0)} />)}</>;
}
