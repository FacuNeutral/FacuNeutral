import { Component, lazy, Suspense, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Minus, PanelRightOpen, Signal, Smartphone, Tablet, Wifi } from "lucide-react";
import { useQuickRenderSettings } from "../state/quickRenderSettings";
import type { DevicePose } from "./PhoneRenderer";
import type { ControlProfile } from "../data/scenarioControls";
import "./device-preview.css";

const PhoneRenderer = lazy(() => import("./PhoneRenderer"));
type Phase = "enter" | "exit" | "shake" | "idle" | "hidden";

class PhoneRenderBoundary extends Component<{ children: ReactNode; onReady: () => void }, { failed: boolean }> {
   state = { failed: false };
   static getDerivedStateFromError() { return { failed: true }; }
   componentDidCatch() { this.props.onReady(); }
   render() { return this.state.failed ? null : this.props.children; }
}

function StatusBar() {
   const [now, setNow] = useState(() => new Date());
   useEffect(() => {
      const timer = window.setInterval(() => setNow(new Date()), 15000);
      return () => window.clearInterval(timer);
   }, []);
   return <div className="device-status" aria-label="Barra de estado simulada">
      <time>{now.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false })}</time>
      <span className="device-island" aria-hidden="true"><i /></span>
      <span className="device-connectivity" aria-hidden="true"><Signal size={15} fill="currentColor" /><Wifi size={16} /><span className="device-battery">98%</span></span>
   </div>;
}

type DeviceControls = {
   onSizeChange: (size: "mobile" | "tablet") => void;
   onMinimize: (minimized: boolean) => void;
};

function DevicePreviewActions({ size, onSizeChange, minimized, onMinimize, contentId }: DeviceControls & {
   size: "mobile" | "tablet";
   minimized: boolean;
   contentId: string;
}) {
   const sizeLabel = size === "mobile" ? "Cambiar a tablet" : "Cambiar a celular";
   const visibilityLabel = minimized ? "Mostrar app" : "Minimizar app";
   return <div className="device-actions canvas-control-stack" role="group" aria-label="Controles del dispositivo">
      <button type="button" aria-label={sizeLabel} title={sizeLabel} onClick={() => onSizeChange(size === "mobile" ? "tablet" : "mobile")}>
         {size === "mobile" ? <Tablet size={18} /> : <Smartphone size={18} />}
      </button>
      <button type="button" aria-label={visibilityLabel} title={visibilityLabel} aria-controls={contentId} aria-expanded={!minimized} onClick={() => onMinimize(!minimized)}>
         {minimized ? <PanelRightOpen size={18} /> : <Minus size={18} />}
      </button>
   </div>;
}

export default function DevicePreview({ children, size, minimized, controls, sceneKey, onHidden, environment, contentId, render3D = true }: {
   size: "mobile" | "tablet";
   minimized: boolean;
   controls?: DeviceControls;
   children: ReactNode; sceneKey: string; onHidden?: () => void;
   contentId?: string;
   render3D?: boolean;
   environment: Pick<ControlProfile, "weather" | "hour" | "screenReflection">;
}) {
   const generatedId = useId();
   const id = contentId ?? generatedId;
   const content = useRef<HTMLDivElement>(null);
   const blackout = useRef<HTMLDivElement>(null);
   const latest = useRef({ sceneKey, children });
   useLayoutEffect(() => { latest.current = { sceneKey, children }; });
   const [shown, setShown] = useState({ sceneKey, children });
   const night = environment.hour < 6 || environment.hour >= 20;
   const wet = environment.weather !== "clear" && environment.weather !== "overcast";
   const reflectionColor = night ? "143 164 228" : wet ? "163 195 228" : environment.weather === "overcast" ? "201 219 232" : "255 232 191";
   const reflectionOpacity = environment.screenReflection * (night ? .09 : wet ? .2 : environment.weather === "overcast" ? .26 : .38);
   const stage = useRef<HTMLDivElement>(null);
   const front = useRef<HTMLDivElement>(null);
   const fallback = useRef<HTMLDivElement>(null);
   const pose = useRef<DevicePose>({ y: 0, rotation: 0, tilt: 0 });
   const sceneMode = useQuickRenderSettings(state => state.sceneMode);
   const no3D = !render3D || sceneMode === "off";
   const [bounds, setBounds] = useState({ width: 390, height: 820 });
   const [phase, setPhase] = useState<Phase>(minimized ? "hidden" : "enter");
   const [ready, setReady] = useState(false);
   const onReady = useCallback(() => setReady(true), []);
   const [previous, setPrevious] = useState({ minimized, sceneKey });
   const active = phase !== "idle" && phase !== "hidden";
   if (previous.minimized !== minimized || previous.sceneKey !== sceneKey) {
      setPrevious({ minimized, sceneKey });
      if (phase === "idle" || phase === "hidden") setReady(false);
      if (previous.minimized !== minimized) setPhase(minimized ? "exit" : "enter");
      else if (!minimized) setPhase("shake");
   } else if (!active && (shown.sceneKey !== sceneKey || shown.children !== children)) {
      setShown({ sceneKey, children });
   }
   useEffect(() => { if (phase === "hidden") onHidden?.(); }, [phase, onHidden]);

   useLayoutEffect(() => {
      const node = stage.current!;
      const observer = new ResizeObserver(([entry]) => setBounds({ width: entry.contentRect.width, height: entry.contentRect.height }));
      observer.observe(node);
      return () => observer.disconnect();
   }, []);
   useLayoutEffect(() => {
      if (!active) return;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
      // Move the entire chassis beyond the viewport, rather than its local canvas.
      const distance = window.innerHeight - stage.current!.getBoundingClientRect().top + 120;
      const paint = (y: number, rotation: number, progress: number) => {
         pose.current = { y, rotation, tilt: 0 };
         const transform = `translateY(${y}px) rotateY(${rotation}rad)`;
         if (front.current) {
            front.current.style.transform = `${transform} translateZ(19px)`;
            // Explicit culling also covers browsers that flatten backdrop-filter descendants.
            front.current.style.visibility = Math.cos(rotation) >= 0 ? "visible" : "hidden";
            if (phase === "shake") {
               front.current.style.transform = `translateX(${Math.sin(progress * Math.PI * 20) * 1.6 * Math.sin(progress * Math.PI)}px)`;
            }
         }
         if (fallback.current) {
            fallback.current.style.transform = `${transform} rotateY(180deg) translateZ(19px)`;
            fallback.current.style.opacity = Math.cos(rotation) < 0 ? "1" : "0";
         }
      };
      // Hold the initial rear-facing pose until the temporary renderer is ready.
      if (phase === "enter") paint(distance, Math.PI, 0);
      if (phase !== "shake" && !no3D && !ready && !reduced.matches) return;
      const travelMs = 700;
      const holdMs = 500;
      const flipMs = 650;
      const duration = phase === "shake" ? 420 : travelMs + holdMs + flipMs;
      // Opacity is composited without an SVG mask or a generated noise texture.
      // Hold the screen fully dark around the content replacement.
      const fades = phase === "shake" && !reduced.matches ? [
         content.current?.animate([
            { opacity: 1, offset: 0 }, { opacity: 0, offset: .42 },
            { opacity: 0, offset: .58 }, { opacity: 1, offset: 1 },
         ], { duration, fill: "both" }),
         blackout.current?.animate([
            { opacity: 0, offset: 0 }, { opacity: 1, offset: .42 },
            { opacity: 1, offset: .58 }, { opacity: 0, offset: 1 },
         ], { duration, fill: "both" }),
      ] : [];
      const smooth = (value: number) => {
         const p = Math.max(0, Math.min(1, value));
         return p * p * (3 - 2 * p);
      };
      let frame = 0;
      const start = performance.now();
      let swapped = false;
      const tick = (now: number) => {
         const t = reduced.matches ? 1 : Math.min(1, (now - start) / duration);
         const elapsed = t * duration;
         if (phase === "shake") {
            if (t >= .5 && !swapped) { setShown(latest.current); swapped = true; }
            paint(0, 0, t);
         } else {
            // Reverse the same path on exit: turn, hold the back, then descend.
            const elapsedForward = phase === "exit" ? duration - elapsed : elapsed;
            const lift = smooth(elapsedForward / travelMs);
            const flip = smooth((elapsedForward - travelMs - holdMs) / flipMs);
            paint(distance * (1 - lift), Math.PI * (1 - flip), t);
         }
         if (t < 1) frame = requestAnimationFrame(tick);
         else {
            if (!minimized) {
               paint(0, 0, 1);
               // Rest on the native pixel grid, without a composited 3D text layer.
               if (front.current) front.current.style.transform = "none";
            }
            setPhase(minimized ? "hidden" : "idle");
         }
      };
      frame = requestAnimationFrame(tick);
      return () => {
         cancelAnimationFrame(frame);
         fades.forEach(animation => animation?.cancel());
      };
   }, [phase, active, no3D, ready, bounds.height, minimized, sceneKey]);

   return <aside className="device-preview" data-size={size} data-phase={phase} data-minimized={minimized} style={{ "--screen-reflection-color": reflectionColor, "--screen-reflection-opacity": reflectionOpacity } as CSSProperties} aria-label="Preview de la aplicación">
      {controls && <DevicePreviewActions size={size} minimized={minimized} contentId={id} {...controls} />}
      <div ref={stage} className="device-stage" aria-hidden={minimized} inert={minimized || active}>
         {active && phase !== "shake" && !no3D && <div className="device-renderer" aria-hidden="true"><PhoneRenderBoundary onReady={onReady}><Suspense fallback={null}><PhoneRenderer pose={pose} {...bounds} onReady={onReady} /></Suspense></PhoneRenderBoundary></div>}
         {active && phase !== "shake" && <div ref={fallback} className="device-fallback-back" aria-hidden="true"><span className="device-fallback-cameras"><i /><i /><i /></span><span className="device-back-emblem">◒</span></div>}
         <div ref={front} className="device-front" id={id}>
            <span className="device-rim" aria-hidden="true" />
            <div className="device-screen">
               <StatusBar />
               <div ref={content} className="device-app-content" data-app-mount>{shown.sceneKey === sceneKey ? children : shown.children}</div>
               <div className="device-reflection" data-active={environment.screenReflection > 0} aria-hidden="true" />
               <div ref={blackout} className="device-blackout" aria-hidden="true" />
            </div>
         </div>
      </div>
   </aside>;
}
