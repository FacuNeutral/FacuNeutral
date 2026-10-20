import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import type { LoadingSettings } from "./loadingPolicy";
import { DEFAULT_LOADING } from "./loadingPolicy";

import { INITIAL, LoadingContext, type LoadingSnapshot } from "./loadingContext";

export function LoadingSession({ settings = DEFAULT_LOADING, children, onComplete }: { settings?: LoadingSettings; children: ReactNode; onComplete: () => void }) {
   const [snapshot, setSnapshot] = useState(INITIAL);
   const failed = useRef(false);
   const report = useCallback((value: LoadingSnapshot) => {
      if (value.error) failed.current = true;
      if (failed.current && !value.error) return;
      setSnapshot(value); if (value.complete) onComplete();
   }, [onComplete]);
   const value = useMemo(() => ({ settings, report }), [settings, report]);
   return <LoadingContext.Provider value={value}>
      {children}
      {!snapshot.complete && <div className="pointer-events-none absolute left-1/2 top-5 z-30 w-[min(360px,80%)] -translate-x-1/2 rounded-xl border border-white/15 bg-slate-950/85 px-4 py-3 text-white shadow-xl backdrop-blur" aria-label="Carga del escenario" aria-busy="true">
         <div className="flex items-center justify-between gap-3 text-xs"><span role="status" className="flex items-center gap-2">{!snapshot.error && <span aria-hidden="true" className="inline-block size-3 animate-spin rounded-full border border-white/25 border-t-white will-change-transform" />}{snapshot.error ? "No se pudo completar la carga" : snapshot.label}</span><span>{snapshot.progress}%</span></div>
         <div role="progressbar" aria-label="Progreso del escenario" aria-valuemin={0} aria-valuemax={100} aria-valuenow={snapshot.progress} className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/15">
            <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${snapshot.progress}%`, background: settings.color }} />
         </div>
         {snapshot.error && <div className="pointer-events-auto mt-2 text-xs"><p>{snapshot.error}</p><button className="mt-2 rounded bg-white/15 px-3 py-1" onClick={() => location.reload()}>Reintentar carga</button></div>}
      </div>}
   </LoadingContext.Provider>;
}
