import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { PanelRightOpen, Signal, Smartphone, Tablet, Wifi, X } from "lucide-react";
import carryingHand from "@/assets/images/device-carrying-hand.webp";
import type { ControlProfile } from "../data/scenarioControls";
import AutomaticGuideButton from "./AutomaticGuideButton";
import { useSlidingAppControls } from "./useSlidingAppControls";
import "./device-preview.css";

type Phase = "enter" | "exit" | "resize" | "shake" | "idle" | "hidden";
const HANDOFF_MS = 1000;
const SLIDE_END = .72;
const RESIZE_RELEASE_MS = 180;

function smoothStep(value: number) {
   const p = Math.max(0, Math.min(1, value));
   return p * p * (3 - 2 * p);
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
   return <div className="device-actions canvas-control-stack" data-app-control-group="app" role="group" aria-label="Controles del dispositivo">
      <button type="button" aria-label={visibilityLabel} title={visibilityLabel} aria-controls={contentId} aria-expanded={!minimized} onClick={() => onMinimize(!minimized)}>
         {minimized ? <PanelRightOpen size={18} /> : <X size={18} />}
      </button>
      <button type="button" aria-label={sizeLabel} title={sizeLabel} onClick={() => onSizeChange(size === "mobile" ? "tablet" : "mobile")}>
         {size === "mobile" ? <Tablet size={18} /> : <Smartphone size={18} />}
      </button>
      <AutomaticGuideButton />
   </div>;
}

export default function DevicePreview({ children, size, minimized, controls, sceneKey, onHidden, environment, contentId }: {
   size: "mobile" | "tablet";
   minimized: boolean;
   controls?: DeviceControls;
   children: ReactNode; sceneKey: string; onHidden?: () => void;
   contentId?: string;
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
   const preview = useRef<HTMLElement>(null);
   const captureControls = useSlidingAppControls(minimized, true);
   const carrier = useRef<HTMLDivElement>(null);
   const hand = useRef<HTMLImageElement>(null);
   const front = useRef<HTMLDivElement>(null);
   const handoffProgress = useRef(0);
   const [phase, setPhase] = useState<Phase>(minimized ? "hidden" : "enter");
   const [previous, setPrevious] = useState({ minimized, sceneKey, size });
   const active = phase !== "idle" && phase !== "hidden";
   if (previous.minimized !== minimized || previous.sceneKey !== sceneKey || previous.size !== size) {
      setPrevious({ minimized, sceneKey, size });
      if (previous.minimized !== minimized) setPhase(minimized ? "exit" : "enter");
      else if (previous.sceneKey !== sceneKey && (phase === "idle" || phase === "shake")) setPhase("shake");
      else if (previous.size !== size && phase === "idle" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
         setPhase("resize");
      }
   } else if (!active && (shown.sceneKey !== sceneKey || shown.children !== children)) {
      setShown({ sceneKey, children });
   }
   useEffect(() => { if (phase === "hidden") onHidden?.(); }, [phase, onHidden]);

   useLayoutEffect(() => {
      if (phase !== "enter" && phase !== "exit") return;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
      const device = carrier.current!;
      const grip = hand.current!;
      const stageNode = stage.current!;
      const rect = stageNode.getBoundingClientRect();
      const zoom = rect.height / stageNode.offsetHeight || 1;
      const distance = Math.max(0, window.innerHeight - rect.top) / zoom + 24;
      const target = phase === "enter" ? 1 : 0;
      const initial = handoffProgress.current;
      const startedAt = performance.now();
      const finish = () => setPhase(target === 1 ? "idle" : "hidden");
      const paint = (progress: number) => {
         handoffProgress.current = progress;
         const lift = smoothStep(progress / SLIDE_END);
         const release = smoothStep((progress - SLIDE_END) / (1 - SLIDE_END));
         device.style.transform = lift === 1 ? "" : `translateY(${distance * (1 - lift)}px)`;
         grip.style.opacity = String(smoothStep(progress / .18) * (1 - release));
         grip.style.setProperty("--hand-release", String(release));
      };
      let frame = 0;
      const tick = (now: number) => {
         if (reduced.matches) {
            handoffProgress.current = target;
            device.style.transform = "";
            grip.style.opacity = "0";
            finish();
            return;
         }
         const elapsed = (now - startedAt) / HANDOFF_MS;
         const progress = target === 1
            ? Math.min(1, initial + elapsed)
            : Math.max(0, initial - elapsed);
         paint(progress);
         if (progress === target) finish();
         else frame = requestAnimationFrame(tick);
      };
      tick(startedAt);
      return () => cancelAnimationFrame(frame);
   }, [phase]);

   useLayoutEffect(() => {
      if (phase !== "resize") return;
      const image = hand.current!;
      const style = getComputedStyle(image);
      const reachMs = parseFloat(style.getPropertyValue("--device-resize-delay"));
      const travelMs = parseFloat(style.getPropertyValue("--device-resize-duration"));
      const duration = reachMs + travelMs + RESIZE_RELEASE_MS;
      const grip = image.animate([
         { opacity: 0, translate: "-18px 12px", easing: "ease-out" },
         { opacity: 1, translate: "0px 0px", offset: reachMs / duration },
         { opacity: 1, translate: "0px 0px", offset: (reachMs + travelMs) / duration, easing: "ease-in" },
         { opacity: 0, translate: "-18px 12px" },
      ], { duration });
      grip.onfinish = () => setPhase("idle");
      return () => grip.cancel();
   }, [phase, size]);

   useLayoutEffect(() => {
      if (phase !== "shake") return;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
      const duration = 420;
      const screen = front.current!;
      // Hold the screen fully dark around the content replacement.
      const fades = reduced.matches ? [] : [
         content.current?.animate([
            { opacity: 1, offset: 0 }, { opacity: 0, offset: .42 },
            { opacity: 0, offset: .58 }, { opacity: 1, offset: 1 },
         ], { duration, fill: "both" }),
         blackout.current?.animate([
            { opacity: 0, offset: 0 }, { opacity: 1, offset: .42 },
            { opacity: 1, offset: .58 }, { opacity: 0, offset: 1 },
         ], { duration, fill: "both" }),
      ];
      let frame = 0;
      const start = performance.now();
      let swapped = false;
      const tick = (now: number) => {
         const t = reduced.matches ? 1 : Math.min(1, (now - start) / duration);
         if (t >= .5 && !swapped) { setShown(latest.current); swapped = true; }
         screen.style.transform = t === 1 ? "" : `translateX(${Math.sin(t * Math.PI * 20) * 1.6 * Math.sin(t * Math.PI)}px)`;
         if (t < 1) frame = requestAnimationFrame(tick);
         else setPhase("idle");
      };
      frame = requestAnimationFrame(tick);
      return () => {
         cancelAnimationFrame(frame);
         screen.style.transform = "";
         fades.forEach(animation => animation?.cancel());
      };
   }, [phase, sceneKey]);

   return <aside ref={preview} className="device-preview" data-size={size} data-phase={phase} data-minimized={minimized} style={{
      "--screen-reflection-color": reflectionColor,
      "--screen-reflection-opacity": reflectionOpacity,
   } as CSSProperties} aria-label="Preview de la aplicación">
      {controls && <DevicePreviewActions size={size} minimized={minimized} contentId={id} onSizeChange={controls.onSizeChange}
         onMinimize={next => { captureControls(preview.current); controls.onMinimize(next); }} />}
      <div ref={stage} className="device-stage" aria-hidden={minimized} inert={minimized || (active && phase !== "resize")}>
         <div ref={carrier} className="device-carrier">
            <div ref={front} className="device-front" id={id}>
               <span className="device-rim" aria-hidden="true" />
               <div className="device-screen">
                  <StatusBar />
                  <div ref={content} className="device-app-content" data-app-mount>{shown.sceneKey === sceneKey ? children : shown.children}</div>
                  <div className="device-reflection" data-active={environment.screenReflection > 0} aria-hidden="true" />
                  <div ref={blackout} className="device-blackout" aria-hidden="true" />
               </div>
            </div>
            <img ref={hand} className="device-carrying-hand" src={carryingHand} alt="" width={540} height={405} draggable={false} />
         </div>
      </div>
   </aside>;
}
