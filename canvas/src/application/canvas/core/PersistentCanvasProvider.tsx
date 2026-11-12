import { lazy, Suspense, useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useQuickRenderSettings } from "../state/quickRenderSettings";
import { PersistentViewportContext, type PersistentViewportRegistration } from "./persistentViewportContext";
import { DebugContext } from "../development/debug/debugOptions";

const CanvasViewportRenderer = lazy(() => import("./CanvasViewport").then(module => ({ default: module.CanvasViewportRenderer })));

/** Move a stable renderer host between section layouts without replacing its React root. */
export default function PersistentCanvasProvider({ children, renderEnabled = true }: { children: ReactNode; renderEnabled?: boolean }) {
   const disabled = useQuickRenderSettings(state => state.sceneMode === "off");
   const [host] = useState(() => {
      const element = document.createElement("div");
      element.style.cssText = "position:relative;width:100%;height:100%";
      return element;
   });
   const parking = useRef<HTMLDivElement>(null);
   const owner = useRef<HTMLDivElement | null>(null);
   const [registration, setRegistration] = useState<PersistentViewportRegistration | null>(null);
   const [active, setActive] = useState(false);
   const [generation, setGeneration] = useState(0);
   const recreate = useCallback(() => setGeneration(value => value + 1), []);
   const update = useCallback((next: PersistentViewportRegistration) => {
      owner.current = next.host;
      if (host.parentElement !== next.host) next.host.appendChild(host);
      setRegistration(next);
      setActive(true);
   }, [host]);
   const release = useCallback((previous: HTMLDivElement) => {
      if (owner.current !== previous) return;
      owner.current = null;
      // Keep measurable dimensions while parked: zero width would unmount the resolution boundary.
      parking.current?.appendChild(host);
      setActive(false);
   }, [host]);
   const value = useMemo(() => ({ update, release, recreate }), [update, release, recreate]);
   return <PersistentViewportContext.Provider value={value}>
      <div ref={parking} aria-hidden="true" inert style={{ position: "absolute", inset: 0, visibility: "hidden", pointerEvents: "none" }} />
      {children}
      {renderEnabled && !disabled && registration && createPortal(<Suspense fallback={null}><DebugContext.Provider value={registration.debug}>
         <CanvasViewportRenderer key={generation} {...registration.props} active={active} />
      </DebugContext.Provider></Suspense>, host)}
   </PersistentViewportContext.Provider>;
}
