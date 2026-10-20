import { useCallback, useEffect, useRef, useState } from "react";
import type { DebugOptions } from "./debugOptions";
import { createDebugSettings, type DebugCommand } from "./debugSettings";
import { DEBUG_ENDPOINT, debugRepository } from "./debugRepository";
import { useDebugRenderStore } from "./debugRenderStore";

export default function useDebugSettings() {
   const [options, setOptions] = useState(() => useDebugRenderStore.getState().options ?? createDebugSettings().current);
   const latestOptions = useRef(options);
   const [ready, setReady] = useState(false);
   const [busy, setBusy] = useState(false);
   const [status, setStatus] = useState("Cargando configuración del proyecto…");
   const revision = useRef(0);
   const applyOptions = useCallback((value: DebugOptions) => {
      latestOptions.current = value; setOptions(value); useDebugRenderStore.getState().setOptions(value);
   }, []);
   const load = useCallback(async () => {
      try {
         const saved = await debugRepository.load();
         applyOptions(saved.current); setReady(true); setStatus("Guardado en JSON del proyecto");
      } catch { setStatus("No se pudo cargar el JSON. Inicia el servidor local y reintenta."); }
   }, [applyOptions]);
   useEffect(() => { void load(); }, [load]);
   useEffect(() => {
      if (!ready) return;
      // A last keepalive request also covers a reload while writes are still queued.
      const persistBeforeUnload = () => {
         void fetch(DEBUG_ENDPOINT, {
            method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true,
            body: JSON.stringify({ action: "current", options: latestOptions.current }),
         }).catch(() => undefined);
      };
      window.addEventListener("beforeunload", persistBeforeUnload);
      return () => window.removeEventListener("beforeunload", persistBeforeUnload);
   }, [ready]);
   const persist = async (command: DebugCommand) => {
      const id = ++revision.current;
      setStatus("Guardando en JSON…");
      try {
         const saved = await debugRepository.save(command);
         if (revision.current === id) setStatus("Guardado en JSON del proyecto");
         return saved;
      } catch (error) {
         if (revision.current === id) setStatus(error instanceof Error ? error.message : "Error al guardar el JSON");
         throw error;
      }
   };
   const update = (patch: Partial<DebugOptions>) => {
      const next = { ...latestOptions.current, ...patch };
      applyOptions(next);
      void persist({ action: "current", options: next }).catch(() => undefined);
   };
   const action = async (command: "restore" | "defaults") => {
      setBusy(true);
      try {
         const saved = await persist(command === "restore" ? { action: "restore" } : { action: "defaults", options: latestOptions.current });
         applyOptions(saved.current);
      } catch { /* The persistence status keeps the failure visible. */ }
      finally { setBusy(false); }
   };
   const exit = async (onExit: () => void) => {
      if (!ready) { onExit(); return; }
      try {
         // Save the latest controls again so an earlier failed request can be retried on exit.
         await persist({ action: "current", options: latestOptions.current });
         await debugRepository.flush(); onExit();
      } catch { /* Stay in debugging so unsaved controls can be retried. */ }
   };
   return { options, ready, busy, status, update, load, action, exit };
}
