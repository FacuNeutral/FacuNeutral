import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { LoadingHologramContext } from "./LoadingHologram";
import type { LoadingSettings } from "./loadingPolicy";
import { DEFAULT_LOADING } from "./loadingPolicy";

import { INITIAL, LoadingContext, type LoadingSnapshot } from "./loadingContext";

export function LoadingSession({ settings = DEFAULT_LOADING, children, onComplete }: { settings?: LoadingSettings; children: ReactNode; onComplete: () => void }) {
   const [snapshot, setSnapshot] = useState(INITIAL);
   const failed = useRef(false);
   const hologramCanvas = useRef<HTMLCanvasElement>(null);
   const hologram = useMemo(() => ({ target: hologramCanvas, progress: snapshot.progress, color: settings.color, complete: snapshot.complete }), [snapshot.progress, snapshot.complete, settings.color]);
   const report = useCallback((value: LoadingSnapshot) => {
      if (value.error) failed.current = true;
      if (failed.current && !value.error) return;
      setSnapshot(value); if (value.complete) onComplete();
   }, [onComplete]);
   const value = useMemo(() => ({ settings, report }), [settings, report]);
   return <LoadingContext.Provider value={value}><LoadingHologramContext.Provider value={hologram}>
      {children}
      {!snapshot.complete && <div className="pointer-events-none absolute left-1/2 top-1/2 z-30 max-h-[90%] w-[min(420px,90%)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-white/20 bg-slate-950/60 p-6 text-white shadow-2xl backdrop-blur-md" aria-label="Carga del escenario" aria-busy={!snapshot.error}>
         <div className="flex items-center justify-between gap-3"><h2 className="text-base font-semibold">{snapshot.error ? "Carga interrumpida" : "Preparando tu escenario"}</h2><span className="text-lg font-semibold tabular-nums" style={{ color: settings.color }}>{snapshot.progress}%</span></div>
         <canvas ref={hologramCanvas} width={300} height={248} className="mx-auto h-52 w-full max-w-64" role="img" aria-label={`Gallina holográfica 3D, construida al ${snapshot.progress}%`} />
         <ol aria-label="Tareas de carga" className="space-y-2.5 text-sm">
            {(snapshot.tasks ?? [{ id: "prepare", label: snapshot.label, state: "active" }]).map(task => <li key={task.id} data-loading-state={task.state} className={`flex items-center gap-3 ${task.state === "pending" ? "text-white/45" : "text-white/95"}`}>
               {task.state === "complete" ? <svg aria-label="Completado" viewBox="0 0 20 20" className="size-4 shrink-0" style={{ color: settings.color }}><path d="m4 10 4 4 8-9" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  : <span aria-label={task.state === "active" ? "Cargando" : "Pendiente"} className={`inline-block size-4 shrink-0 rounded-full border border-white/20 ${task.state === "active" && !snapshot.error ? "animate-spin will-change-transform" : ""}`} style={task.state === "active" ? { borderTopColor: settings.color } : undefined} />}
               <span>{task.label}</span>
            </li>)}
         </ol>
         <div role="progressbar" aria-label="Progreso del escenario" aria-valuemin={0} aria-valuemax={100} aria-valuenow={snapshot.progress} className="mt-5 h-2 overflow-hidden rounded-full bg-white/15">
            <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${snapshot.progress}%`, background: settings.color }} />
         </div>
         <p role="status" className="mt-2 text-xs text-white/60">{snapshot.error ? "Puedes volver a intentar la carga." : snapshot.label}</p>
         {snapshot.error && <div className="pointer-events-auto mt-2 text-xs"><p>{snapshot.error}</p><button className="mt-2 rounded bg-white/15 px-3 py-1" onClick={() => location.reload()}>Reintentar carga</button></div>}
      </div>}
   </LoadingHologramContext.Provider></LoadingContext.Provider>;
}
