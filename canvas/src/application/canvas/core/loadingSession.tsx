import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { AnimatePresence, motion } from "motion/react";
import { createPortal } from "react-dom";
import type { AtmosphereSettings } from "../data/scenarioSchema";
import { LoadingHologramContext } from "./LoadingHologram";
import { DEFAULT_LOADING, type LoadingSettings } from "./loadingPolicy";
import { INITIAL, LoadingContext, type LoadingSnapshot, type LoadingTask } from "./loadingContext";
import DeveloperCredit from "../ui/DeveloperCredit";
import "./loadingSession.css";

export function LoadingSession({ settings = DEFAULT_LOADING, atmosphere, children, onComplete, onFinishing }: { settings?: LoadingSettings; atmosphere?: AtmosphereSettings; children: ReactNode; onComplete: () => void; onFinishing?: () => void }) {
   const showScreen = settings.showScreen;
   const [snapshot, setSnapshot] = useState(INITIAL);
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
      if (!showScreen && snapshot.complete) finishFade();
   }, [showScreen, snapshot.complete, finishFade]);
   const hologram = useMemo(() => ({ target: hologramCanvas, progress: snapshot.progress, color: settings.color, secondaryColor: settings.secondaryColor, finishing: snapshot.complete, complete: dismissed, settings, atmosphere, onFinished: finishExit }), [snapshot.progress, snapshot.complete, dismissed, settings, atmosphere, finishExit]);
   const report = useCallback((value: LoadingSnapshot) => {
      if (value.error) failed.current = true;
      if (finished.current || (failed.current && !value.error)) return;
      if (value.complete) finished.current = true;
      setSnapshot(value);
   }, []);
   const value = useMemo(() => ({ settings, report }), [settings, report]);
   // Keep the scene's providers stable so retiring the loader never remounts the farm.
   return <LoadingContext.Provider value={value}><LoadingHologramContext.Provider value={dismissed || (!showScreen && !snapshot.error) ? null : hologram}>
      {children}
      {createPortal(<AnimatePresence>{!dismissed && (showScreen || snapshot.error) && <LoadingOverlay key="loader" settings={settings} snapshot={snapshot} hologramCanvas={hologramCanvas} onFadeComplete={finishFade} />}</AnimatePresence>, document.fullscreenElement ?? document.body)}
   </LoadingHologramContext.Provider></LoadingContext.Provider>;
}

/** Unmounted after its exit fade; no loader UI or animations remain in the scene. */
function LoadingOverlay({ settings, snapshot, hologramCanvas, onFadeComplete }: { settings: LoadingSettings; snapshot: LoadingSnapshot; hologramCanvas: RefObject<HTMLCanvasElement | null>; onFadeComplete: () => void }) {
   const eggFilterId = useId();
   const tasks: LoadingTask[] = snapshot.tasks ?? [{ id: "prepare", label: snapshot.label, state: "active" }];
   const previous = tasks.filter(task => task.state === "complete").slice(-1)[0];
   const active = tasks.find(task => task.state === "active");
   const visibleTasks = snapshot.complete ? [] : [previous, active].filter((task): task is LoadingTask => Boolean(task));
   const style = {
      "--loading-background-opacity": settings.backgroundOpacity ?? DEFAULT_LOADING.backgroundOpacity,
      "--loading-diamond-color": settings.diamondColor ?? DEFAULT_LOADING.diamondColor,
      "--loading-grid-line-width": `${settings.cardGridLineWidth ?? DEFAULT_LOADING.cardGridLineWidth}px`,
      "--loading-grid-size": `${settings.cardGridSize ?? DEFAULT_LOADING.cardGridSize}px`,
      "--loading-grid-color": settings.cardGridColor ?? DEFAULT_LOADING.cardGridColor,
      "--loading-card-opacity": settings.cardOpacity ?? DEFAULT_LOADING.cardOpacity,
      "--loading-primary": settings.color,
      "--loading-secondary": settings.secondaryColor ?? DEFAULT_LOADING.secondaryColor,
      "--loading-accent": snapshot.complete ? settings.secondaryColor ?? DEFAULT_LOADING.secondaryColor : settings.color,
      "--loading-progress": `${snapshot.progress}%`,
   } as CSSProperties;
   return <motion.div className="scenario-loading-container" style={style} initial={{ opacity: 0 }}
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
            <svg width="0" height="0" aria-hidden="true" className="scenario-loading-filter"><defs>
               <filter id={eggFilterId} colorInterpolationFilters="sRGB" x="0" y="0" width="100%" height="100%">
                  <feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  6 6 6 0 -0.1" />
               </filter>
            </defs></svg>
            {snapshot.error && <h2>Carga interrumpida</h2>}
            <canvas ref={hologramCanvas} width={480} height={400} className="scenario-loading-hologram" role="img" aria-label={snapshot.complete ? "Gallina con texturas, picoteando en el centro" : `Gallina holográfica 3D, construida al ${snapshot.progress}%`} />
            <ol className="scenario-loading-tasks" aria-label="Tareas de carga">
               <AnimatePresence initial={false} mode="popLayout">{visibleTasks.map(task => <motion.li layout key={task.id} data-loading-state={task.state} initial={{ opacity: 0, y: 14 }} animate={{ opacity: task.state === "complete" ? 0.5 : 1, y: 0 }} exit={{ opacity: 0, y: -16, filter: "blur(3px)" }} transition={{ duration: 0.35 }}>
                  {task.state === "complete" ? <span aria-label="Completado">✓</span> : <span className={snapshot.error ? "" : "scenario-loading-spinner"} aria-label="Cargando" />}
                  {task.label}
               </motion.li>)}</AnimatePresence>
            </ol>
            <p className="scenario-loading-number" role={snapshot.complete ? undefined : "status"} aria-hidden={snapshot.complete}>{snapshot.progress}%</p>
            <div className="scenario-loading-progress-slot">
               {snapshot.complete ? <motion.p className="scenario-loading-starting" role="status" aria-label="INICIANDO..." initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  INICIANDO<span className="scenario-loading-dots" aria-hidden="true"><span>.</span><span>.</span><span>.</span></span>
               </motion.p> : <div role="progressbar" aria-label="Progreso del escenario" aria-valuemin={0} aria-valuemax={100} aria-valuenow={snapshot.progress} className="scenario-loading-track">
                  <div className="scenario-loading-fill" />
                  <div className="scenario-loading-egg-travel" aria-hidden="true"><span className="scenario-loading-egg-position"><img src={`${import.meta.env.BASE_URL}favicon.png`} className="scenario-loading-egg" style={{ filter: `url(#${eggFilterId})` }} alt="" draggable={false} /></span></div>
               </div>}
            </div>
            {snapshot.error && <div className="scenario-loading-error"><p>{snapshot.error}</p><button onClick={() => location.reload()}>Reintentar carga</button></div>}
         </section>
         <DeveloperCredit className="scenario-loading-credit" />
         </div>
      </motion.div>;
}
