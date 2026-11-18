import { useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { AnimatePresence, motion } from "motion/react";
import { createPortal } from "react-dom";
import type { AtmosphereSettings } from "../data/scenarioSchema";
import { LoadingHologramContext } from "./LoadingHologram";
import { DEFAULT_LOADING, type LoadingSettings } from "./loadingPolicy";
import { INITIAL, LoadingContext, type LoadingSnapshot, type LoadingTask } from "./loadingContext";
import { DebugContext } from "../development/debug/debugOptions";
import DeveloperCredit from "../ui/DeveloperCredit";
import { useDisplayedLoadingProgress } from "../ui/useDisplayedLoadingProgress";
import "./loadingSession.css";
import { initializeSceneCache, isScenePrepared, rememberPreparedScene, sceneCacheKey } from "./persistentSceneCache";

export function LoadingSession({ cacheInput, ...props }: { cacheInput?: unknown; settings?: LoadingSettings; atmosphere?: AtmosphereSettings; children: ReactNode; onComplete: () => void; onFinishing?: () => void; inline?: boolean; label?: string; accent?: string; onProgress?: (snapshot: LoadingSnapshot) => void }) {
   const raw = useContext(DebugContext)?.hideLoadingInterface === true;
   // Capture the initial scenario only. Live edits must never remount a running scene.
   const [initialInput] = useState(() => cacheInput);
   const [cache, setCache] = useState<{ key?: string; cached: boolean } | null>(() => initialInput ? null : { cached: false });
   useEffect(() => {
      if (!initialInput) return;
      let cancelled = false;
      // The startup timeout or Vite HMR may reach this module before hydration finishes.
      void initializeSceneCache().then(() => sceneCacheKey(initialInput, null)).then(key => { if (!cancelled) setCache({ key, cached: isScenePrepared(key) }); });
      return () => { cancelled = true; };
   }, [initialInput]);
   if (!cache && !raw) return props.inline ? null : <div role="status">{props.label ?? "Preparando escenario…"}</div>;
   return <ResolvedLoadingSession {...props} cacheKey={cache?.key} cached={cache?.cached ?? false} raw={raw} />;
}

function ResolvedLoadingSession({ settings = DEFAULT_LOADING, atmosphere, children, onComplete, onFinishing, inline = false, label, accent, onProgress, cacheKey, cached, raw }: { settings?: LoadingSettings; atmosphere?: AtmosphereSettings; children: ReactNode; onComplete: () => void; onFinishing?: () => void; inline?: boolean; label?: string; accent?: string; onProgress?: (snapshot: LoadingSnapshot) => void; cacheKey?: string; cached: boolean; raw: boolean }) {
   const [initiallyCached] = useState(cached);
   useEffect(() => { performance.mark?.("canvas-loading-start", { detail: { cached: initiallyCached } }); }, [initiallyCached]);
   const showScreen = !raw && settings.showScreen && !inline && (!cached || !!label);
   const [snapshot, setSnapshot] = useState(INITIAL);
   useEffect(() => { onProgress?.(snapshot); }, [snapshot, onProgress]);
   const [dismissed, setDismissed] = useState(false);
   const failed = useRef(false), finished = useRef(false);
   const exitFinished = useRef(false);
   const fadeFinished = useRef(false);
   const hologramCanvas = useRef<HTMLCanvasElement>(null);
   useEffect(() => {
      if (snapshot.complete && !snapshot.error) onFinishing?.();
   }, [snapshot.complete, snapshot.error, onFinishing]);
   const finishExit = useCallback(() => {
      if (!finished.current || !fadeFinished.current || failed.current || exitFinished.current) return;
      exitFinished.current = true;
      setDismissed(true);
      onComplete();
   }, [onComplete]);
   const finishFade = useCallback(() => {
      fadeFinished.current = true;
      finishExit();
   }, [finishExit]);
   useEffect(() => {
      if (!snapshot.complete) return;
      if (label) {
         finishFade();
      } else if (!showScreen) {
         const timer = window.setTimeout(finishFade, 0);
         return () => window.clearTimeout(timer);
      }
   }, [label, showScreen, snapshot.complete, finishFade]);
   const hologram = useMemo(() => ({ target: hologramCanvas, progress: snapshot.progress, color: accent ?? settings.color, secondaryColor: settings.secondaryColor, finishing: !label && snapshot.complete, complete: dismissed, settings, atmosphere, direct: !!label, onFinished: finishExit }), [snapshot.progress, snapshot.complete, dismissed, settings, atmosphere, label, accent, finishExit]);
   const report = useCallback((value: LoadingSnapshot) => {
      if (value.error) { failed.current = true; rememberPreparedScene(cacheKey, false); }
      if (finished.current || (failed.current && !value.error)) return;
      if (value.complete) {
         finished.current = true;
         rememberPreparedScene(cacheKey);
         performance.mark?.("canvas-loading-complete", { detail: { cached } });
      }
      setSnapshot(value);
   }, [cacheKey, cached]);
   const value = useMemo(() => ({ settings, cached, report, ready: dismissed }), [settings, cached, report, dismissed]);
   // Keep the scene's providers stable so retiring the loader never remounts the farm.
   const visible = !raw && !inline && !dismissed && (showScreen || snapshot.error) && !(label && snapshot.complete);
   return <LoadingContext.Provider value={value}><LoadingHologramContext.Provider value={visible ? hologram : null}>
      {children}
      {raw && snapshot.error && <p role="alert">{snapshot.error}</p>}
      {createPortal(<AnimatePresence>{visible && <LoadingOverlay key="loader" settings={settings} snapshot={snapshot} label={label} accent={accent} hologramCanvas={hologramCanvas} onFadeComplete={finishFade} />}</AnimatePresence>, document.fullscreenElement ?? document.body)}
   </LoadingHologramContext.Provider></LoadingContext.Provider>;
}

/** Unmounted after its exit fade; no loader UI or animations remain in the scene. */
function LoadingOverlay({ settings, snapshot, label, accent, hologramCanvas, onFadeComplete }: { settings: LoadingSettings; snapshot: LoadingSnapshot; label?: string; accent?: string; hologramCanvas: RefObject<HTMLCanvasElement | null>; onFadeComplete: () => void }) {
   const progress = useDisplayedLoadingProgress(snapshot);
   const tasks: LoadingTask[] = snapshot.tasks ?? [{ id: "prepare", label: snapshot.label, state: "active" }];
   const previous = tasks.filter(task => task.state === "complete").slice(-1)[0];
   const active = tasks.find(task => task.state === "active");
   const visibleTasks = snapshot.complete ? [] : [previous, active].filter((task): task is LoadingTask => Boolean(task));
   const style = {
      "--loading-background-opacity": settings.backgroundOpacity ?? DEFAULT_LOADING.backgroundOpacity,
      "--loading-diamond-color": accent ?? settings.diamondColor ?? DEFAULT_LOADING.diamondColor,
      "--loading-grid-line-width": `${settings.cardGridLineWidth ?? DEFAULT_LOADING.cardGridLineWidth}px`,
      "--loading-grid-size": `${settings.cardGridSize ?? DEFAULT_LOADING.cardGridSize}px`,
      "--loading-grid-color": settings.cardGridColor ?? DEFAULT_LOADING.cardGridColor,
      "--loading-card-opacity": settings.cardOpacity ?? DEFAULT_LOADING.cardOpacity,
      "--loading-primary": settings.color,
      "--loading-secondary": settings.secondaryColor ?? DEFAULT_LOADING.secondaryColor,
      "--loading-accent": accent ?? (snapshot.complete ? settings.secondaryColor ?? DEFAULT_LOADING.secondaryColor : settings.color),
      "--loading-progress": `${progress}%`,
   } as CSSProperties;
   return <motion.div className="scenario-loading-container" data-compact={!!label} style={style} initial={label ? false : { opacity: 0 }}
      variants={{ visible: { opacity: 1, transition: { duration: 0.4 } }, complete: { opacity: 0, transition: { delay: 1.4, duration: 0.5, ease: "easeOut" } } }}
      animate={snapshot.complete ? "complete" : "visible"} exit={{ opacity: 0, transition: { duration: 0 } }}
      onAnimationComplete={definition => { if (definition === "complete") onFadeComplete(); }}>
         <div className={`scenario-loading-diamonds${snapshot.complete ? " scenario-loading-diamonds--complete" : ""}`} aria-hidden="true">
            {[2, 4, 6, 8, 10].map((step, index) => <div key={step} className="scenario-loading-diamond" style={{ "--diamond-step": step, "--diamond-delay": `${-index * 0.09}s` } as CSSProperties}>
               {[0, 1, 2, 3].map(corner => <span key={corner} className="scenario-loading-diamond-fragment" />)}
            </div>)}
         </div>
         <div className="scenario-loading-frame">
         <section className={`scenario-loading-card${snapshot.complete ? " scenario-loading-card--complete" : ""}`} aria-label="Carga del escenario" aria-busy={!snapshot.error && !snapshot.complete}>
            {snapshot.error && <h2>Carga interrumpida</h2>}
            <canvas ref={hologramCanvas} width={480} height={400} className="scenario-loading-hologram" role="img" aria-label={snapshot.complete ? "Gallina con texturas, picoteando en el centro" : `Gallina holográfica 3D, construida al ${snapshot.progress}%`} />
            {label ? <p className="scenario-loading-tasks" role="status">{label}</p> : <ol className="scenario-loading-tasks" aria-label="Tareas de carga">
               <AnimatePresence initial={false} mode="popLayout">{visibleTasks.map(task => <motion.li layout key={task.id} data-loading-state={task.state} initial={{ opacity: 0, y: 14 }} animate={{ opacity: task.state === "complete" ? 0.5 : 1, y: 0 }} exit={{ opacity: 0, y: -16, filter: "blur(3px)" }} transition={{ duration: 0.35 }}>
                  {task.state === "complete" ? <span aria-label="Completado">✓</span> : <span className={snapshot.error ? "" : "scenario-loading-spinner"} aria-label="Cargando" />}
                  {task.label}
               </motion.li>)}</AnimatePresence>
            </ol>}
            <p className="scenario-loading-number" role={snapshot.complete ? undefined : "status"} aria-hidden={snapshot.complete}>{progress}%</p>
            <div className="scenario-loading-progress-slot">
               {snapshot.complete && !label ? <motion.p className="scenario-loading-starting" role="status" aria-label="INICIANDO..." initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  INICIANDO<span className="scenario-loading-dots" aria-hidden="true"><span>.</span><span>.</span><span>.</span></span>
               </motion.p> : <div role="progressbar" aria-label="Progreso del escenario" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} className="scenario-loading-track">
                  <div className="scenario-loading-fill" />
                  <div className="scenario-loading-brand-travel" aria-hidden="true"><span className="scenario-loading-brand-position"><img src={`${import.meta.env.BASE_URL}brand/poultry-track-white-small.png`} className="scenario-loading-brand" width={38} height={38} alt="" draggable={false} /></span></div>
               </div>}
            </div>
            {snapshot.error && <div className="scenario-loading-error"><p>{snapshot.error}</p><button onClick={() => location.reload()}>Reintentar carga</button></div>}
         </section>
         <DeveloperCredit className="scenario-loading-credit" />
         </div>
      </motion.div>;
}
