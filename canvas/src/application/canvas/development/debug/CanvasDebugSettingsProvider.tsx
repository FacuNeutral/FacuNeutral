import { useEffect, type ReactNode } from "react";
import { DebugContext } from "./debugOptions";
import { loadDebugRenderSettings, useDebugRenderStore } from "./debugRenderStore";

export default function CanvasDebugSettingsProvider({ children }: { children: ReactNode }) {
   const options = useDebugRenderStore(state => state.options);
   useEffect(() => { void loadDebugRenderSettings(); }, []);
   if (!options) return <div className="flex h-full items-center justify-center text-sm text-slate-300">Cargando ajustes del canvas…</div>;
   return <DebugContext.Provider value={options}>{children}</DebugContext.Provider>;
}
