import { startTransition, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Eye, EyeOff, Camera, ChevronLeft, ChevronRight, Minus, Plus, House, Smartphone, Tablet, PanelRightOpen, Settings, X } from "lucide-react";
import { create } from "zustand";
import { useAdminMode } from "@/main/zustand/adminMode";
import { PrimaryButton } from "@/main/components/ui/primary-button";
import ScenarioPortrait from "./ScenarioPortrait";
import { resolveReducedPortrait } from "@/iagro/use-cases/assets/images/chat/farmer-v1/resource";
import { portraitResource, scenarioPortrait } from "../data/portraitAnimations";
import { usePortraitDatabase } from "../state/portraitAnimations";
import story from "../data/environment-story.json";
import { lazy, memo, Suspense } from "react";
import { useQuickRenderSettings } from "../state/quickRenderSettings";
import DevicePreview from "./DevicePreview";
import AutomaticGuideButton from "./AutomaticGuideButton";
import { useSlidingAppControls } from "./useSlidingAppControls";
import { QuickRenderControlsTarget } from "./QuickRenderControls";
import EnvironmentWeatherCard from "./EnvironmentWeatherCard";
import ScenarioControlTools from "./ScenarioControlTools";
import FarmDashboardBridge from "./FarmDashboardBridge";
import { useFarmControls } from "@/iagro/use-cases/dashboard/data/farmControls";
import { scenarioId as dashboardScenarioId } from "@/iagro/use-cases/dashboard/config/dashboard";
import SensorIntroduction, { IntroductionLoadingStatus } from "./SensorIntroduction";
import IntroductionBackdrop from "./IntroductionBackdrop";
import { useScenarioControls } from "../state/scenarioControlsStore";
import { ACTOR_DISSOLVE_MS, advanceStage, startActorDissolve, useStages } from "../state/stagesStore";
import { useStageRuntime } from "../state/useStageRuntime";
import { CONTROL_IDS, type ControlId } from "../data/scenarioControls";
import { useDebugRenderStore } from "../development/debug/debugRenderStore";
import { INITIAL } from "../core/loadingContext";
import { useDisplayedLoadingProgress } from "./useDisplayedLoadingProgress";
import { MAX_CANVAS_WIDTH } from "../core/canvasResolution";
import { resolveTimeOfDay, skyGradientColors } from "../environment/lighting/timeOfDay";
import { weatherSettings } from "../environment/weather/weatherMode";
import type { CanvasViewControls, PointerPickRequest } from "../core/CanvasViewport";
import "./environment-designer.css";
import "./app-preview.css";

const { scenarios, stages, ui } = story;

type AmbientFramePainter = (canvas: HTMLCanvasElement) => void;

function SceneAmbientEdges({ setPainter }: { setPainter: (paint: AmbientFramePainter | null) => void }) {
   const left = useRef<HTMLCanvasElement>(null);
   const right = useRef<HTMLCanvasElement>(null);

   useEffect(() => {
      const leftContext = left.current?.getContext("2d");
      const rightContext = right.current?.getContext("2d");
      if (!leftContext || !rightContext) return;
      leftContext.globalCompositeOperation = "copy";
      rightContext.globalCompositeOperation = "copy";

      const paint: AmbientFramePainter = source => {
         if (!source.width || !source.height) return;
         const sampleWidth = Math.max(1, Math.round(source.width * .18));
         // Mirror a small strip from each side so the scene edge meets its own colors.
         for (const [context, x] of [[leftContext, 0], [rightContext, source.width - sampleWidth]] as const) {
            const { width, height } = context.canvas;
            context.drawImage(source, x, 0, sampleWidth, source.height, 0, 0, width, height);
         }
      };

      setPainter(paint);
      return () => setPainter(null);
   }, [setPainter]);

   return <div className="story-ambient" aria-hidden="true">
      <div><canvas ref={left} width={20} height={64} /></div>
      <div><canvas ref={right} width={20} height={64} /></div>
   </div>;
}
const Canvas = memo(lazy(() => import("../Canvas")));
// Keep the loading illustration terminal across designer/section remounts in this page session.
let introductionLoadingCompleted = false;
// Remember starting only until the page reloads, including across section remounts.
type ResolutionChoice = "ignore" | "fit";
const useStorySession = create(() => ({ started: false, reviewed: new Set<string>(), resolutionChoice: null as ResolutionChoice | null }));

function ResolutionPrompt({ onChoose }: { onChoose: (choice: ResolutionChoice) => void }) {
   const title = useId();
   const ignore = useRef<HTMLButtonElement>(null);
   const fit = useRef<HTMLButtonElement>(null);
   useEffect(() => {
      const previous = document.activeElement;
      ignore.current?.focus();
      return () => {
         if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
      };
   }, []);

   return <div className="story-resolution-overlay">
      <section className="story-resolution-prompt story-glass" role="dialog" aria-modal="true" aria-labelledby={title} onKeyDown={event => {
         if (event.key === "Escape") {
            event.preventDefault();
            onChoose("ignore");
         } else if (event.key === "Tab") {
            event.preventDefault();
            (document.activeElement === ignore.current ? fit : ignore).current?.focus();
         }
      }}>
         <div className="story-narration">
            <p id={title}>¿Quieres que ajuste la resolución para mejorar la experiencia?</p>
            <div className="story-resolution-actions story-actions"><div>
               <PrimaryButton ref={ignore} variant="subtle" onClick={() => onChoose("ignore")}>Ignorar</PrimaryButton>
               <PrimaryButton ref={fit} onClick={() => onChoose("fit")}>Ajustar automáticamente <ChevronRight aria-hidden="true" /></PrimaryButton>
            </div></div>
         </div>
      </section>
   </div>;
}
const POINTER_PARTICLE_COLORS: Record<string, string[]> = {
   leaves: ["#7fa94c", "#a9bd5b", "#537b35"], feathers: ["#fff6df", "#d9c8a7", "#bf9367"],
   straw: ["#ebc34e", "#f6da78", "#bd9238"], water: ["#71cfff", "#b5eaff", "#419edd"], sensor: ["#ff6975", "#ffb4bb"],
   corn: ["#f2bb32", "#ffdc63", "#d99020"],
};
const POINTER_FEATHER_COLORS = {
   white: ["#fff6df", "#e8dcc5", "#d9c8a7"],
   brown: ["#67432c", "#92603c", "#ba8750", "#e8c982", "#fff0d4"],
   black: ["#171c25", "#2b343d", "#40554f"],
   duck: ["#875635", "#fff6df", "#287653"],
};

/** Decorative pointer feedback stays outside the application preview. */
function ScenarioPointer({ pageZoom }: { pageZoom: number }) {
   const effect = useRef<HTMLDivElement>(null);
   useEffect(() => {
      const root = effect.current!;
      const host = root.parentElement!;
      const ring = root.querySelector<HTMLElement>(".story-pointer-ring")!;
      const position = root.querySelector<HTMLElement>(".story-pointer-position")!;
      const glow = root.querySelector<HTMLElement>(".story-pointer-glow")!;
      const burst = root.querySelector<HTMLElement>(".story-pointer-burst")!;
      let feathers: Animation[] = [];
      let glowPulse: Animation | undefined;
      let ringPulse: Animation | undefined;
      let lastPick = -Infinity;
      let sensorHovered = false;
      let pointerFrame = 0;
      let pointerX = 0, pointerY = 0;
      const kindAt = (event: PointerEvent, target: Element, sensorsOnly = false, activate = false): { kind: string; featherPalette?: PointerPickRequest["featherPalette"] } => {
         if (target.closest(".sensor-card")) return { kind: "electric" };
         if (target.closest("button, a, input, select, textarea, [role='button']")) return { kind: "electric" };
         const canvas = target.closest(".story-scene")?.querySelector("canvas[data-render-state]");
         if (!canvas) return { kind: "electric" };
         const request: PointerPickRequest = { x: event.clientX, y: event.clientY, sensorsOnly, activate, activationStamp: event.timeStamp, kind: null };
         canvas.dispatchEvent(new CustomEvent("canvas:pointer-pick", { detail: request }));
         return { kind: request.kind ?? "dots", featherPalette: request.featherPalette };
      };
      const clearFeathers = () => { feathers.forEach(animation => animation.cancel()); feathers = []; };
      const hide = () => { cancelAnimationFrame(pointerFrame); root.dataset.visible = "false"; root.dataset.pressed = "false"; clearFeathers(); glowPulse?.cancel(); ringPulse?.cancel(); };
      const release = (event: PointerEvent) => {
         if (event.button !== 0 || root.dataset.pressed !== "true") return;
         const scale = getComputedStyle(ring).scale;
         root.dataset.pressed = "false";
         ringPulse?.cancel();
         if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) ringPulse = ring.animate([{ scale }, { scale: "1.45", offset: .25 }, { scale: "1" }], { duration: 160, easing: "ease-out" });
         glowPulse?.cancel();
         glowPulse = glow.animate([{ opacity: 1 }, { opacity: .5 }], { duration: 180, easing: "ease-out" });
      };
      const updatePointer = (event: PointerEvent) => {
         const receiver = event.target;
         if (event.pointerType !== "mouse" || !(receiver instanceof Element)) { hide(); return null; }
         // The pointer event already carries the hit-tested target unless orbit controls captured it.
         const target = receiver.hasPointerCapture(event.pointerId) ? document.elementFromPoint(event.clientX, event.clientY) ?? receiver : receiver;
         if (target.closest(".story-app-panel, iframe")) {
            hide(); return null;
         }
         const bounds = root.getBoundingClientRect();
         pointerX = (event.clientX - bounds.left) / pageZoom;
         pointerY = (event.clientY - bounds.top) / pageZoom;
         if (!target.closest(".story-scene")) sensorHovered = false;
         else if (performance.now() - lastPick > 100) {
            sensorHovered = kindAt(event, target, true).kind === "sensor";
            lastPick = performance.now();
         }
         position.style.transform = `translate3d(${pointerX}px, ${pointerY}px, 0)`;
         glow.style.transform = `translate3d(${pointerX}px, ${pointerY}px, 0)`;
         root.dataset.sensor = String(sensorHovered);
         root.dataset.visible = "true";
         return target;
      };
      const move = (event: PointerEvent) => {
         cancelAnimationFrame(pointerFrame);
         pointerFrame = requestAnimationFrame(() => updatePointer(event));
      };
      const click = (event: PointerEvent) => {
         cancelAnimationFrame(pointerFrame);
         const target = updatePointer(event);
         if (!target || event.button !== 0) return;
         burst.style.left = `${pointerX}px`;
         burst.style.top = `${pointerY}px`;
         const { kind, featherPalette } = kindAt(event, target, false, true);
         burst.dataset.kind = kind;
         root.dataset.sensor = String(kind === "sensor");
         clearFeathers();
         const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
         glowPulse?.cancel();
         root.dataset.pressed = "true";
         ringPulse?.cancel();
         if (!reduced) ringPulse = ring.animate([{ scale: "1" }, { scale: "1.55", offset: .4 }, { scale: "1.3" }], { duration: 180, easing: "ease-out" });
         if (!reduced) {
            const phase = Math.random() * Math.PI * 2;
            feathers = Array.from(burst.children, (feather, index) => {
               const angle = phase + (index + Math.random() * .6) / burst.children.length * Math.PI * 2;
               const distance = (44 + Math.random() * 34) * 1.5;
               const x = Math.cos(angle), y = Math.sin(angle);
               const rotation = angle * 180 / Math.PI + 90;
               const size = .65 + Math.random() * .45;
               const palette = featherPalette ? POINTER_FEATHER_COLORS[featherPalette] : POINTER_PARTICLE_COLORS[kind];
               (feather as SVGElement).style.color = palette ? palette[index % palette.length] : "inherit";
               return feather.animate([
                  { opacity: 0, transform: `translate(${x * 12}px, ${y * 12}px) rotate(${rotation}deg) scale(.4)`, offset: 0 },
                  { opacity: 1, transform: `translate(${x * 24}px, ${y * 24}px) rotate(${rotation + 12}deg) scale(${size})`, offset: .15 },
                  { opacity: 1, offset: .75 },
                  { opacity: 0, transform: `translate(${x * distance}px, ${y * distance + 12}px) rotate(${rotation + 35 + Math.random() * 40}deg) scale(${size * .7})`, offset: 1 },
               ], { duration: kind === "electric" ? 150 + Math.random() * 90 : 450 + Math.random() * 180, easing: "ease-out" });
            });
         }
      };
      host.addEventListener("pointermove", move);
      host.addEventListener("pointerover", move);
      host.addEventListener("pointerdown", click);
      host.addEventListener("pointerleave", hide);
      window.addEventListener("blur", hide);
      window.addEventListener("pointerup", release);
      window.addEventListener("pointercancel", hide);
      return () => {
         host.removeEventListener("pointermove", move);
         host.removeEventListener("pointerover", move);
         host.removeEventListener("pointerdown", click);
         host.removeEventListener("pointerleave", hide);
         window.removeEventListener("blur", hide);
         window.removeEventListener("pointerup", release);
         window.removeEventListener("pointercancel", hide);
         cancelAnimationFrame(pointerFrame);
         clearFeathers();
         glowPulse?.cancel();
         ringPulse?.cancel();
      };
   }, [pageZoom]);
   return <div ref={effect} className="story-pointer-effect" data-visible="false" aria-hidden="true">
      <span className="story-pointer-glow" />
      <span className="story-pointer-position"><svg className="story-pointer-ring" width="48" height="48" viewBox="0 0 48 48"><circle cx="24" cy="24" r="18" pathLength="100" /><path className="story-pointer-mesh" d="M12 11v26m6-30v34m6-35v36m6-35v34m6-30v26M11 12h26M7 18h34M6 24h36M7 30h34M11 36h26" /></svg></span>
      <div className="story-pointer-burst">{Array.from({ length: 8 }, (_, index) => <svg key={index} className="story-pointer-feather" width="14" height="20" viewBox="0 0 24 32">
         <g data-particle="feathers"><path className="story-pointer-feather-vane" d="M5 25C-1 17 10 1 20 2c3 10-2 23-15 23Z" /><path d="M3 30 18 5M7 23l-2-7m5 2 8-2m-5-3-1-6m-1 13 8-1" /></g>
         <g data-particle="leaves"><path d="M3 27C-2 12 9 2 21 2c0 15-5 25-18 25Z" fill="currentColor" /><path d="m2 30 15-23M8 21l8-1m-5-5-1-6" stroke="#e5edbb" strokeOpacity=".7" /></g>
         <path data-particle="straw" d="m6 30 7-28m0 27 7-24" strokeWidth="2.2" />
         <g data-particle="corn"><path d="M5 10C6 4 18 4 20 10l-1 14c-2 6-13 6-15 0Z" fill="currentColor" stroke="#99621d" /><path d="M8 10c2-2 5-2 8-1M8 14v8" stroke="#fff0a3" /></g>
         <path data-particle="water" d="M12 2C9 10 3 17 3 22a9 9 0 0 0 18 0c0-5-6-12-9-20Z" fill="currentColor" />
         <path data-particle="dots" d="M17 16a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z" fill="currentColor" />
         <g data-particle="electric"><path d="M12 32V23l-6-6 12-7-6-10" strokeWidth="4" strokeOpacity=".18" /><path d="M12 32V23l-6-6 12-7-6-10" strokeWidth="1.2" /></g>
      </svg>)}</div>
   </div>;
}

/** Reveal the complete message in reading order while preserving its layout. */
function DialogueText({ paragraphs }: { paragraphs: string[] }) {
   const characters = Array.from(paragraphs.join(" "));
   return <div className="story-dialogue-text"><p>
      <span className="sr-only">{characters.join("")}</span>
      <span aria-hidden="true">{characters.map((character, index) => <span key={index} className="story-dialogue-character" style={{ animationDelay: `${(index + 1) / characters.length * 499}ms` }}>{character}</span>)}</span>
   </p></div>;
}

/** Small shaded illustrations share the weather card's highlights and depth. */
function ScenarioIcon({ kind }: { kind: string }) {
   const id = useId().replace(/:/g, "");
   const paint = `url(#${id}-paint)`;
   return <svg className="story-scenario-art" viewBox="0 0 48 48" fill="none" aria-hidden="true" data-icon={kind}>
      <defs>
         <linearGradient id={`${id}-paint`} x1="12" y1="5" x2="34" y2="43" gradientUnits="userSpaceOnUse"><stop stopColor="#f3fbff" /><stop offset=".4" stopColor="currentColor" /><stop offset="1" stopColor="currentColor" stopOpacity=".6" /></linearGradient>
         <linearGradient id={`${id}-ivory`} x2="0" y2="1"><stop stopColor="#fff4db" /><stop offset="1" stopColor="#a59d8d" /></linearGradient>
         <radialGradient id={`${id}-lens`} cx=".35" cy=".3"><stop stopColor="#9edfe9" /><stop offset=".35" stopColor="#376879" /><stop offset="1" stopColor="#152b3a" /></radialGradient>
      </defs>
      {kind === "air" ? <>
         <g stroke={paint} strokeWidth="3" strokeLinecap="round">
            <path d="M5 15h24c10 0 10-12 2-12-4 0-6 3-6 5" />
            <path d="M4 24h32c11 0 11 13 3 13-4 0-6-3-6-5" />
            <path d="M9 33h10c9 0 9 12 2 12" />
         </g>
      </> : kind === "storm" ? <>
         <path d="M13 31C3 31 3 19 11 17c-1-10 13-15 19-7 10-3 17 7 12 14 5 9-5 12-11 11H15Z" fill={paint} />
         <path d="M11 19c1-6 7-8 11-6" stroke="#e8f7ff" strokeOpacity=".65" strokeWidth="2.5" strokeLinecap="round" />
         <path d="m25 24-9 13h8l-3 10 13-17h-9l4-6Z" fill="#ffe29a" stroke="#fff0c2" strokeLinejoin="round" />
         <path d="m10 36-2 5m29-5-2 5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      </> : kind === "camera" ? <>
         <path d="M8 29v10h10l7-10" stroke="#b2aa98" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
         <rect x="3" y="31" width="7" height="13" rx="2" fill={`url(#${id}-ivory)`} />
         <path d="m8 12 23-5 12 8-3 19-23 3-10-9Z" fill={`url(#${id}-ivory)`} stroke="#f6e9d1" strokeWidth=".8" />
         <path d="m17 18 25-4-3 20-22 3Z" fill="#303b40" />
         <path d="m7 11 25-5 13 7-28 6-11-5Z" fill="#fff0d2" />
         <ellipse cx="29" cy="26" rx="8" ry="9" transform="rotate(13 29 26)" fill="#141d22" stroke="#7e8d8b" strokeWidth="1.5" />
         <ellipse cx="29" cy="26" rx="5.5" ry="6.5" fill={`url(#${id}-lens)`} />
         <ellipse cx="27" cy="23" rx="1.8" ry="2" fill="#e7ffff" opacity=".85" />
         <g className="story-camera-infrared" stroke="#ff6677" strokeWidth="2" strokeLinecap="round">
            <path d="m35 25 12-6" />
            <path d="m35 28 12 3" />
            <path d="m33 31 9 12" />
         </g>
         <circle cx="33" cy="11" r="2" fill="currentColor" />
      </> : kind === "supplies" ? <>
         <path d="M14 44 32 7" stroke="#a77b36" strokeWidth="3" strokeLinecap="round" />
         <g fill={paint} stroke="#ffe4a6" strokeWidth=".6">
            <path d="M29 15C22 9 28 3 34 3c3 6 1 11-5 12Z" />
            <path d="M26 22c-9-1-12-7-10-13 8 0 13 5 10 13Zm1 0c0-8 7-12 14-10-1 8-6 12-14 10Z" />
            <path d="M22 30c-10-1-13-7-11-13 8 1 13 6 11 13Zm1 0c0-8 7-12 14-10-1 8-6 12-14 10Z" />
            <path d="M18 38c-10-1-13-7-11-13 8 1 13 6 11 13Zm1 0c0-8 7-12 14-10-1 8-6 12-14 10Z" />
         </g>
      </> : <>
         <rect x="7" y="7" width="34" height="34" rx="4" fill={paint} stroke="#bfffd1" strokeWidth=".8" />
         <path d="M10 39h27a3 3 0 0 0 3-3V11" stroke="#17462d" strokeOpacity=".55" strokeWidth="2" strokeLinecap="round" />
         <rect x="13" y="13" width="22" height="22" rx="2" fill="#163b2b" stroke="#b0f5c5" strokeOpacity=".6" />
         <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M19 15v5m10-5v5m-10 8v5m10-5v5M15 19h5m-5 10h5m8-10h5m-5 10h5" />
         </g>
         <rect x="19" y="19" width="10" height="10" rx="1.5" fill={paint} />
         <path d="M21 21h5" stroke="#e0ffea" strokeOpacity=".75" strokeWidth="1.2" strokeLinecap="round" />
         <circle cx="36.5" cy="11.5" r="1.5" fill="#c3ffcf" />
         <circle cx="11" cy="11" r="1" fill="#f1fff4" opacity=".8" />
         <circle cx="37" cy="37" r="1" fill="#f1fff4" opacity=".6" />
      </>}
   </svg>;
}

function MenuSkeleton({ layout = "row", count = 4 }: { layout?: "row" | "column" | "dialogue"; count?: number }) {
   return <div className={`story-menu-skeleton story-menu-skeleton--${layout}`} style={{ "--skeleton-count": count } as CSSProperties} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => <div className="story-skeleton-item" key={index}><i /><span /><span /></div>)}
   </div>;
}

/** Story navigation previews saved control profiles without rewriting the authored farm. */
export default function EnvironmentDesigner({ production = false, pageZoom, onAutoZoom }: { production?: boolean; pageZoom: number; onAutoZoom: () => void }) {
   const no3D = useQuickRenderSettings(state => state.sceneMode === "off");
   const [scenarioId, setScenarioId] = useState(story.initialScenarioId);
   const scenario = scenarios.find(entry => entry.id === scenarioId)!;
   const dashboardScenario = dashboardScenarioId.safeParse(scenarioId).data;
   const rawLoading = useDebugRenderStore(state => state.options?.hideLoadingInterface === true);
   const [sceneRequested, setSceneRequested] = useState(false);
   const { database: portraitDatabase } = usePortraitDatabase();
   useEffect(() => { void useScenarioControls.getState().load(); void useStages.getState().load(); }, []);
   const controlProfile = useScenarioControls(state => production && dashboardScenario ? dashboardScenario : state.database.selected);
   const basePortraitSettings = useScenarioControls(state => state.database.profiles[controlProfile]);
   const { profile: portraitSettings } = useStageRuntime(basePortraitSettings, controlProfile);
   const controlsLoaded = useScenarioControls(state => state.loaded);
   const sackStowed = useStages(state => state.active.scenario === "supplies" && state.supplySackStowed);
   const entityCarried = useStages(state => state.active.scenario === "entities" && state.entityCarried);
   const portraitCharacter = controlProfile === "entities" && entityCarried ? "chicken-farmer" : controlProfile === "supplies" && sackStowed ? "farmer" : portraitSettings.portraitCharacter;
   const portrait = useMemo(() => scenarioPortrait(portraitDatabase, portraitCharacter, portraitSettings.portraitAnimation), [portraitDatabase, portraitCharacter, portraitSettings.portraitAnimation]);
   const farmerPortrait = useMemo(() => portraitResource(portrait.playback, resolveReducedPortrait), [portrait]);
   const viewControls = useRef<CanvasViewControls>(null);
   const hostRef = useRef<HTMLDivElement>(null);
   const updateSkyGradient = useCallback((colors: string[]) => {
      hostRef.current?.style.setProperty("--story-live-sky", colors.length === 1 ? colors[0] : `linear-gradient(in srgb, ${colors.join(", ")})`);
   }, []);
   useLayoutEffect(() => {
      if (no3D) hostRef.current?.style.removeProperty("--story-live-sky");
   }, [no3D]);
   const appPanelRef = useRef<HTMLElement>(null);
   const appToolsRef = useRef<HTMLDivElement>(null);
   const controlRailRef = useRef<HTMLDivElement>(null);
   const dialogueRef = useRef<HTMLElement>(null);
   const cameraToolsRef = useRef<HTMLElement>(null);
   const [hostSize, setHostSize] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
   const sceneArea = useRef<HTMLDivElement>(null);
   const [sceneWidth, setSceneWidth] = useState(0);
   const resolutionChoice = useStorySession(state => state.resolutionChoice);
   const showResolutionPrompt = !no3D && sceneWidth > MAX_CANVAS_WIDTH && resolutionChoice === null;
   const canStartScene = !no3D && sceneWidth > 0 && !showResolutionPrompt;
   useLayoutEffect(() => {
      const area = sceneArea.current;
      if (!area) return;
      const measure = () => setSceneWidth(area.clientWidth);
      const observer = new ResizeObserver(measure);
      observer.observe(area);
      measure();
      return () => observer.disconnect();
   }, []);
   useEffect(() => {
      if (!canStartScene || sceneRequested) return;
      // Paint the menu and apply any chosen zoom before requesting the 3D scene.
      let second = 0;
      const first = requestAnimationFrame(() => {
         second = requestAnimationFrame(() => startTransition(() => setSceneRequested(true)));
      });
      return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); };
   }, [canStartScene, sceneRequested]);
   const [sceneLoading, setLoading] = useState(true);
   const loading = !rawLoading && !no3D && sceneLoading;
   const [loadingSnapshot, setLoadingSnapshot] = useState(INITIAL);
   const displayedProgress = useDisplayedLoadingProgress(loadingSnapshot, loading);
   const started = useStorySession(state => state.started);
   useEffect(() => useQuickRenderSettings.subscribe((state, previous) => {
      if (state.sceneMode === "off" && previous.sceneMode !== "off") { setSceneRequested(false); setLoading(true); setLoadingSnapshot(INITIAL); }
   }), []);
   const onLoadingComplete = useCallback(() => {
      introductionLoadingCompleted = true;
      setLoading(false);
   }, []);
   const [stepId, setCurrentStepId] = useState(scenario.initialStepId);
   const step = scenario.steps.find(entry => entry.id === stepId)!;
   const scanCompleted = useFarmControls(state => state.scanCompleted);
   const pendingDialogue = !scanCompleted && "scanPendingDialogue" in step ? step.scanPendingDialogue : undefined;
   const automaticAdvance = !no3D && controlProfile === scenarioId && "autoAdvance" in step && (step.autoAdvance === "farmerEnteredCorral" || step.autoAdvance === "entityFound" || step.autoAdvance === "entityRescueComplete");
   const stageDatabase = useStages(state => state.database);
   const reviewed = useStorySession(state => state.reviewed);
   const reviewKey = `${scenarioId}:${stepId}`;
   const currentStage = stageDatabase.scenarios[scenarioId as ControlId]?.find(entry => entry.id === stepId);
   // System explanations remain immediately navigable, including the network overview.
   const requiresReview = !step.nextStepId && (scenario.nextScenarioId === null || (scenarioId !== "system" && !!currentStage?.scene &&
      (!!currentStage.supplyRoutine || !!currentStage.stormRoutine || !!currentStage.farmerRoutine ||
       !!currentStage.birdRoutine || currentStage.events.length > 0)));
   const [reviewClock, setReviewClock] = useState({ key: "", remaining: 5 });
   const reviewRemaining = requiresReview && !reviewed.has(reviewKey)
      ? reviewClock.key === reviewKey ? reviewClock.remaining : 5 : 0;
   useEffect(() => {
      if (loading || !requiresReview || reviewed.has(reviewKey)) return;
      const deadline = performance.now() + 5000;
      const tick = () => {
         const remaining = Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
         setReviewClock(previous => previous.key === reviewKey && previous.remaining === remaining ? previous : { key: reviewKey, remaining });
         if (!remaining) {
            useStorySession.setState(state => ({ reviewed: new Set(state.reviewed).add(reviewKey) }));
            window.clearInterval(timer);
         }
      };
      const timer = window.setInterval(tick, 100);
      tick();
      return () => window.clearInterval(timer);
   }, [loading, requiresReview, reviewKey, reviewed]);
   const [cameraAutomatic, setCameraAutomatic] = useState(true);
   const [cameraHint, setCameraHint] = useState(false);
   const [cameraRestoreHint, setCameraRestoreHint] = useState(false);
   const cameraHintTimer = useRef<number | undefined>(undefined);
   const cameraRestoreTimer = useRef<number | undefined>(undefined);
   const sceneRef = useRef<HTMLDivElement>(null);
   const ambientFrame = useRef<AmbientFramePainter | null>(null);
   const setAmbientFrame = useCallback((paint: AmbientFramePainter | null) => { ambientFrame.current = paint; }, []);
   const paintAmbientFrame = useCallback((canvas: HTMLCanvasElement) => ambientFrame.current?.(canvas), []);
   useEffect(() => () => { window.clearTimeout(cameraHintTimer.current); window.clearTimeout(cameraRestoreTimer.current); }, []);
   const showCameraHint = useCallback(() => {
      if (cameraHintTimer.current !== undefined) return;
      setCameraHint(true);
      cameraHintTimer.current = window.setTimeout(() => { cameraHintTimer.current = undefined; setCameraHint(false); }, 3000);
   }, []);
   const hideCameraHint = useCallback(() => {
      window.clearTimeout(cameraHintTimer.current);
      cameraHintTimer.current = undefined;
      setCameraHint(false);
   }, []);
   useEffect(() => {
      const scene = sceneRef.current;
      if (!scene || !cameraAutomatic) return;
      let start: { x: number; y: number } | null = null;
      const down = (event: PointerEvent) => { start = { x: event.clientX, y: event.clientY }; };
      const move = (event: PointerEvent) => {
         if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6) { start = null; showCameraHint(); }
      };
      const end = () => { start = null; };
      scene.addEventListener("pointerdown", down, true);
      scene.addEventListener("pointermove", move, true);
      scene.addEventListener("pointerup", end, true);
      scene.addEventListener("pointercancel", end, true);
      scene.addEventListener("wheel", showCameraHint, { capture: true, passive: true });
      return () => {
         scene.removeEventListener("pointerdown", down, true);
         scene.removeEventListener("pointermove", move, true);
         scene.removeEventListener("pointerup", end, true);
         scene.removeEventListener("pointercancel", end, true);
         scene.removeEventListener("wheel", showCameraHint, true);
      };
   }, [cameraAutomatic, showCameraHint]);
   const navigationTimer = useRef<number | undefined>(undefined);
   useEffect(() => () => window.clearTimeout(navigationTimer.current), []);
   const navigate = (dissolve: boolean, commit: () => void) => {
      if (navigationTimer.current !== undefined) return;
      if (!dissolve || no3D || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
         commit();
         return;
      }
      startActorDissolve();
      navigationTimer.current = window.setTimeout(() => {
         navigationTimer.current = undefined;
         commit();
      }, ACTOR_DISSOLVE_MS);
   };
   const commitStoryPosition = useCallback((nextScenarioId: string, id: string) => {
      if (nextScenarioId === "air-quality" && id === "detect") {
         useFarmControls.setState({ ventilation: { manual: false, automatic: false }, coolingSeconds: 0 });
      }
      if (nextScenarioId === scenarioId && id === stepId) return;
      window.clearTimeout(cameraRestoreTimer.current);
      setCameraRestoreHint(false);
      hideCameraHint();
      setCameraAutomatic(true);
      setScenarioId(nextScenarioId);
      setCurrentStepId(id);
   }, [scenarioId, stepId, hideCameraHint]);
   const setStepId = (id: string) => navigate(scenarioId === "supplies" && stepId !== id, () => commitStoryPosition(scenarioId, id));
   const introduction = (!rawLoading || no3D) && scenarioId === "system" && stepId === scenario.initialStepId;
   const connectivityView = scenarioId === "system"
      ? stepId === "running" ? "farm" : stepId === "connected-apps" ? "desk" : undefined
      : undefined;
   const cameraLocked = cameraAutomatic;
   const cameraControlsDisabled = introduction || no3D;
   useLayoutEffect(() => {
      if (controlProfile === scenarioId) useStages.getState().activate(scenarioId as ControlId, stepId);
   }, [scenarioId, stepId, controlProfile]);
   useEffect(() => {
      if ((!no3D && !introduction) || controlProfile !== scenarioId || loading) return;
      let previous = performance.now();
      const timer = window.setInterval(() => {
         const now = performance.now();
         advanceStage((now - previous) / 1000, true);
         previous = now;
      }, 200);
      return () => window.clearInterval(timer);
   }, [no3D, introduction, controlProfile, scenarioId, stepId, loading]);
   useEffect(() => {
      const next = step.nextStepId;
      if (!automaticAdvance || !next) return;
      const advanceOnEntry = (state: ReturnType<typeof useStages.getState>) => {
         if (state.active.scenario !== scenarioId || state.active.stage !== stepId || !(step.autoAdvance === "entityFound" ? state.entityFound : step.autoAdvance === "entityRescueComplete" ? state.entityRescueComplete : state.farmerEnteredCorral)) return;
         commitStoryPosition(scenarioId, next);
      };
      const unsubscribe = useStages.subscribe(advanceOnEntry);
      advanceOnEntry(useStages.getState());
      return unsubscribe;
   }, [automaticAdvance, scenarioId, stepId, step.nextStepId, step.autoAdvance, commitStoryPosition]);
   const [selectedAppView, setAppView] = useState<"dashboard" | "tools">();
   const [appSize, setAppSize] = useState<"mobile" | "tablet">("mobile");
   const [appMinimizedPreference, setAppMinimizedPreference] = useState(false);
   const adminMode = useAdminMode(state => state.enabled);
   const appSuppressed = hostSize.width < 315;
   const appMinimized = appMinimizedPreference || appSuppressed;
   const [previewPreference, setPreviewPreference] = useState(() => {
      try { return localStorage.getItem("poultry-track:designer-preview") === "true"; } catch { return false; }
   });
   const [leavingPreview, setLeavingPreview] = useState(false);
   const devicePreview = production || previewPreference || leavingPreview;
   const captureControls = useSlidingAppControls(appMinimized, devicePreview);
   const setAppMinimized = useCallback((minimized: boolean) => {
      if (minimized === appMinimizedPreference) return;
      captureControls(controlRailRef.current);
      setAppMinimizedPreference(minimized);
   }, [appMinimizedPreference, captureControls]);
   const togglePreview = () => {
      const next = !previewPreference;
      setPreviewPreference(next);
      setLeavingPreview(!next);
      setAppMinimized(!next);
      try { localStorage.setItem("poultry-track:designer-preview", String(next)); } catch { /* Storage may be unavailable. */ }
   };
   const desktopLayout = hostSize.width >= 1200 &&
      (hostSize.width >= 1400 || !window.matchMedia("(pointer: coarse)").matches);
   const desktopDevicePreview = devicePreview && desktopLayout;
   const appWidth = appSize === "tablet" || (production && hostSize.width >= 768 && hostSize.width < 926) ? 768 : 390;
   const spareWidth = Math.max(0, hostSize.width - MAX_CANVAS_WIDTH);
   const dockWidth = appWidth + 48;
   const deviceDocked = desktopDevicePreview && spareWidth >= dockWidth;
   const sceneRight = deviceDocked ? Math.max(spareWidth / 2, dockWidth) : spareWidth / 2;
   const sceneLeft = spareWidth - sceneRight;
   const previewHudInset = appMinimized ? 0 : deviceDocked ? 72 : appWidth + 84;
   const deviceContentId = useId();
   // Preserve the selected preview width and at least 500px for the farm HUD.
   const appOverlay = hostSize.width < appWidth + 536 || hostSize.height < 480;
   const appView = selectedAppView ?? "dashboard";
   const showDashboard = devicePreview || appView === "dashboard";
   const appVisible = showDashboard && !appMinimized;
   // Match the HUD's compact breakpoint after reserving the dock and camera rail.
   const hudInset = desktopDevicePreview ? sceneRight + previewHudInset : appOverlay || appMinimized ? (hostSize.width <= 600 ? 60 : 72) : appWidth + 118;
   const compactHud = hostSize.width - hudInset - (desktopDevicePreview ? sceneLeft : 0) <= 760;
   const overlayOpen = appOverlay && !appMinimized && !devicePreview;
   const showAmbientEdges = sceneWidth > MAX_CANVAS_WIDTH && sceneRequested && !no3D && !introduction && !loading;
   const restoreAppLabel = production ? "Abrir aplicación de la granja" : ui.appPreview.restore;
   const minimizeAppLabel = production ? "Minimizar aplicación" : ui.appPreview.minimize;
   useEffect(() => {
      const onKeyDown = (event: KeyboardEvent) => {
         if (event.key !== "Escape" || !cameraAutomatic || introduction || no3D || loading || overlayOpen || event.defaultPrevented) return;
         const target = event.target as HTMLElement | null;
         if (target?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return;
         setCameraAutomatic(false);
         hideCameraHint();
         setCameraRestoreHint(true);
         window.clearTimeout(cameraRestoreTimer.current);
         cameraRestoreTimer.current = window.setTimeout(() => setCameraRestoreHint(false), 10000);
      };
      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
   }, [cameraAutomatic, introduction, no3D, loading, overlayOpen, hideCameraHint]);
   useEffect(() => {
      const host = hostRef.current;
      if (!host) return;
      const observer = new ResizeObserver(([entry]) => {
         const { left, top } = host.getBoundingClientRect();
         host.style.setProperty("--story-content-left", `${left / pageZoom}px`);
         host.style.setProperty("--story-content-top", `${top / pageZoom}px`);
         setHostSize({ width: entry.contentRect.width, height: entry.contentRect.height });
      });
      observer.observe(host);
      return () => observer.disconnect();
   }, [pageZoom]);
   useEffect(() => {
      if (!dialogueRef.current || !hostRef.current) return;
      const host = hostRef.current;
      const observer = new ResizeObserver(entries => {
         for (const entry of entries) {
            const camera = entry.target === cameraToolsRef.current;
            const size = camera
               ? entry.borderBoxSize[0]?.inlineSize ?? entry.target.getBoundingClientRect().width
               : entry.borderBoxSize[0]?.blockSize ?? entry.target.getBoundingClientRect().height;
            host.style.setProperty(camera ? "--story-camera-width" : "--story-dialogue-height", `${size}px`);
         }
      });
      observer.observe(dialogueRef.current);
      if (cameraToolsRef.current) observer.observe(cameraToolsRef.current);
      return () => observer.disconnect();
   }, []);
   useEffect(() => {
      if (!overlayOpen || showResolutionPrompt || !appPanelRef.current) return;
      const panel = appPanelRef.current;
      const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const selector = 'a[href], button:not(:disabled), select:not(:disabled), input:not(:disabled), textarea:not(:disabled), [tabindex="0"]';
      const focusable = () => [
         ...Array.from(appToolsRef.current?.querySelectorAll<HTMLElement>(selector) ?? []),
         ...Array.from(panel.querySelectorAll<HTMLElement>(selector)),
      ].filter(element => element.getClientRects().length > 0 && getComputedStyle(element).visibility === "visible");
      focusable()[0]?.focus();
      const onKeyDown = (event: KeyboardEvent) => {
         if (event.defaultPrevented) return;
         if (event.key === "Escape") {
            event.preventDefault();
            setAppMinimized(true);
         } else if (event.key === "Tab") {
            const elements = focusable();
            const first = elements[0], last = elements[elements.length - 1];
            if (event.shiftKey && document.activeElement === first) {
               event.preventDefault();
               last?.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
               event.preventDefault();
               first?.focus();
            }
         }
      };
      document.addEventListener("keydown", onKeyDown);
      return () => {
         document.removeEventListener("keydown", onKeyDown);
         queueMicrotask(() => {
            if (previousFocus?.isConnected && !previousFocus.closest("[inert]")) previousFocus.focus();
         });
      };
   }, [overlayOpen, showResolutionPrompt, setAppMinimized]);
   const previousHudProfile = useRef(controlProfile);
   useEffect(() => {
      if (previousHudProfile.current === controlProfile) return;
      previousHudProfile.current = controlProfile;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const panels = [dialogueRef.current, hostRef.current?.querySelector<HTMLElement>(".story-weather")];
      const animations = panels.map(panel => panel?.animate([
         { opacity: 1, offset: 0 },
         { opacity: .5, offset: .25 },
         { opacity: .5, offset: .55 },
         { opacity: 1, offset: 1 },
      ], { duration: 500, easing: "ease-in-out" }));
      return () => animations.forEach(animation => animation?.cancel());
   }, [controlProfile]);
   useEffect(() => {
      if (!production && controlsLoaded && CONTROL_IDS.includes(scenarioId as ControlId) && useScenarioControls.getState().database.selected !== scenarioId) {
         useScenarioControls.getState().select(scenarioId as ControlId);
      }
   }, [scenarioId, controlsLoaded, production]);
   const stepIndex = scenario.steps.indexOf(step);
   const stageIndex = stages.findIndex(entry => entry.id === step.stageId);
   const nextScenario = scenarios.find(entry => entry.id === scenario.nextScenarioId);
   const destinationScenario = nextScenario ?? scenarios.find(entry => entry.id === story.initialScenarioId);
   useEffect(() => {
      if (!no3D && sceneRequested) void import("../assets/manifest").then(module => module.preloadStoryScene()).catch(error => console.error("Story asset preload failed", error));
   }, [no3D, sceneRequested]);
   useEffect(() => {
      const nextScenario = step.nextStepId ? scenario : destinationScenario;
      const nextStep = nextScenario?.steps.find(entry => entry.id === (step.nextStepId ?? nextScenario.initialStepId));
      if (!nextScenario || !nextStep) return;
      const nextStage = stageDatabase.scenarios[nextScenario.id as ControlId]?.find(entry => entry.id === nextStep.id);
      const settings = { ...useScenarioControls.getState().database.profiles[nextScenario.id as ControlId], ...nextStage?.overrides };
      const nextPortrait = scenarioPortrait(portraitDatabase, settings.portraitCharacter, settings.portraitAnimation);
      const resource = portraitResource(nextPortrait.playback, resolveReducedPortrait);
      const urls = new Set([resource.base, ...resource.clips.flatMap(clip => clip.frames.map(frame => frame.src))]);
      urls.forEach(src => { const image = new Image(); image.src = src; void image.decode().catch(() => {}); });
      // Preload once on entry without activating or advancing the destination simulation.
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [reviewKey, no3D, stageDatabase, portraitDatabase]);
   const continuesScenario = !!step.nextStepId;
   const chooseScenario = (id: string) => {
      const next = scenarios.find(entry => entry.id === id)!;
      const suppliesTransition = scenarioId === "supplies" || id === "supplies";
      navigate(suppliesTransition && (scenarioId !== id || stepId !== next.initialStepId), () => {
         // Story profiles update the mounted farm without starting a new loading session.
         commitStoryPosition(next.id, next.initialStepId);
         if (!production && CONTROL_IDS.includes(id as ControlId) && controlProfile !== id) useScenarioControls.getState().select(id as ControlId);
      });
   };
   const advance = () => {
      if (loading || reviewRemaining > 0) return;
      useStorySession.setState({ started: !!step.nextStepId || !!nextScenario, ...(!step.nextStepId && !nextScenario ? { reviewed: new Set<string>() } : {}) });
      if (step.nextStepId) setStepId(step.nextStepId);
      else chooseScenario(destinationScenario?.id ?? story.initialScenarioId);
   };
   const destinationLabel = nextScenario?.name ?? ui.restartLabel;
   const nextLabel = loading ? "Cargando" : introduction && !started ? "Comenzar"
      : continuesScenario ? ui.nextLabel : destinationLabel;
   const progress = loading ? Math.max(0, Math.min(100, loadingSnapshot.progress)) : 100;
   const fallbackSky = skyGradientColors(resolveTimeOfDay(portraitSettings.hour).sky, weatherSettings(portraitSettings.weather));
   const previewToggleLabel = previewPreference ? "Editar app" : "Preview de la app";
   const sizeLabel = appSize === "mobile" ? "Cambiar a tablet" : "Cambiar a celular";
   const visibilityLabel = appMinimized ? restoreAppLabel : minimizeAppLabel;
   const appViewLabel = showDashboard ? "Ajustes de escenario" : "Volver a la app";
   const setRenderControlsTarget = useContext(QuickRenderControlsTarget);
   const speaker = portrait.character.name === "dev" ? "Desarrollador de Software" : controlProfile === "supplies" ? "Granjera" : portrait.character.name;
   const narratorPortrait = <ScenarioPortrait transitionKey={controlProfile} characterId={portrait.character.id} resource={farmerPortrait} alt={portrait.character.name} paused={false} weather={(controlProfile === "supplies" && sackStowed ? "none" : portraitSettings.portraitEvent)} hour={portraitSettings.hour} hourTransitionSeconds={portraitSettings.hourTransitionSeconds} tint={portraitSettings.portraitTint} tintIntensity={portraitSettings.portraitTintIntensity} skyWeather={portraitSettings.weather} tintColors={portraitSettings.portraitTintColors} />;

   return <div ref={hostRef} className="environment-designer" data-device-preview={devicePreview} data-desktop-device-preview={desktopDevicePreview} data-device-docked={deviceDocked} data-introduction={introduction} data-scenario={scenario.id} data-hud-layout={compactHud ? "compact" : "regular"} data-loading={loading} data-app-size={appSize} data-app-layout={appOverlay ? "overlay" : "docked"} data-app-minimized={appMinimized} style={{ "--app-preview-width": `${appWidth}px`, "--story-hud-inset": `${hudInset}px`, "--story-scene-left": `${sceneLeft}px`, "--story-scene-right": `${sceneRight}px`, "--story-canvas-gutter": `${Math.max(0, (sceneWidth - MAX_CANVAS_WIDTH) / 2)}px`, "--story-sky": `linear-gradient(in srgb, ${fallbackSky.join(", ")})` } as CSSProperties}>
      {!showResolutionPrompt && <ScenarioPointer pageZoom={pageZoom} />}
      <div className="story-content" inert={showResolutionPrompt}>
      <div className="story-control-rail" ref={controlRailRef}>
      <div className="story-side-tools" data-app-control-group="app" hidden={appSuppressed}>
         <div ref={appToolsRef} className="story-app-tools canvas-control-stack" role="group" aria-label="Controles de la app">
            <button type="button" aria-label={visibilityLabel} title={visibilityLabel} aria-expanded={!appMinimized} aria-controls={devicePreview ? deviceContentId : "story-app-content"} onClick={() => setAppMinimized(!appMinimized)}>{appMinimized ? <PanelRightOpen size={18} /> : <X size={18} />}</button>
            <button type="button" aria-label={sizeLabel} title={sizeLabel} onClick={() => setAppSize(appSize === "mobile" ? "tablet" : "mobile")}>{appSize === "mobile" ? <Tablet size={18} /> : <Smartphone size={18} />}</button>
            {showDashboard && <AutomaticGuideButton />}
            {!production && adminMode && <button type="button" aria-label={previewToggleLabel} title={previewToggleLabel} aria-pressed={previewPreference} onClick={togglePreview}>{previewPreference ? <EyeOff size={18} /> : <Eye size={18} />}</button>}
            {!production && !devicePreview && !appMinimized && <button type="button" aria-label={appViewLabel} title={appViewLabel} aria-pressed={!showDashboard} onClick={() => {
               setAppView(showDashboard ? "tools" : "dashboard");
               if (!showDashboard && dashboardScenario && controlProfile !== dashboardScenario) useScenarioControls.getState().select(dashboardScenario);
            }}><Settings size={18} /></button>}
         </div>
      </div>
      <div className="story-view-tools" data-app-control-group="view">
      {!production && <div className="story-render-tools" ref={setRenderControlsTarget} />}
      <nav ref={cameraToolsRef} className="story-camera-tools canvas-control-stack" aria-label={ui.viewControls.label} inert={loading || overlayOpen} aria-hidden={loading || overlayOpen}>
         {loading && <MenuSkeleton layout="column" />}
         <button disabled={cameraControlsDisabled} aria-label={ui.viewControls.zoomIn} title={ui.viewControls.zoomIn} onClick={() => { if (cameraLocked) showCameraHint(); viewControls.current?.zoom(1.2); }}><Plus size={26} /></button>
         <button disabled={cameraControlsDisabled} aria-label={ui.viewControls.zoomOut} title={ui.viewControls.zoomOut} onClick={() => { if (cameraLocked) showCameraHint(); viewControls.current?.zoom(1 / 1.2); }}><Minus size={26} /></button>
         <button disabled={cameraControlsDisabled} aria-label={ui.viewControls.reset} title={ui.viewControls.reset} onClick={() => { if (cameraLocked) showCameraHint(); viewControls.current?.reset(); }}><House size={22} /></button>
         <button className="story-camera-mode" data-hint={cameraRestoreHint} disabled={cameraControlsDisabled} aria-label={cameraAutomatic ? "Cámara automática: cambiar a manual" : "Cámara manual: volver a automática"} aria-pressed={cameraAutomatic} title={cameraAutomatic ? "Cámara automática · cambiar a manual" : "Cámara manual · volver a automática"} onClick={() => { setCameraAutomatic(value => !value); setCameraRestoreHint(false); hideCameraHint(); }}><Camera size={22} aria-hidden="true" /></button>
      </nav>
      </div>
      </div>
      <div className="story-workspace" inert={overlayOpen} aria-busy={loading}>
      <div ref={sceneArea} className="story-scene">
         {introduction && <IntroductionBackdrop progress={progress} complete={!loading || introductionLoadingCompleted} />}
         <div ref={sceneRef} className="story-live-scene" aria-hidden={introduction || loading} inert={introduction || loading}>
            {no3D ? <div className="canvas-ui-only" role="status">Vista de interfaz · 3D desactivado</div> : sceneRequested && <Suspense fallback={null}><Canvas background={introduction || loading} inlineLoading storySimulation storyId={scenarioId} storyStepId={stepId} loadingAccent={scenario.color} onLoadingProgress={setLoadingSnapshot} presentation showDiagnostics={!production} controlProfile={controlProfile} connectivityView={connectivityView} cameraLocked={cameraLocked} viewControlsRef={viewControls} onLoadingComplete={onLoadingComplete} onSkyGradient={updateSkyGradient} onFrameRendered={paintAmbientFrame} measureUnscaled /></Suspense>}
         </div>
         {showAmbientEdges && <SceneAmbientEdges setPainter={setAmbientFrame} />}
      </div>
      {(!desktopDevicePreview || appMinimized) && <EnvironmentWeatherCard loading={loading} controlProfile={controlProfile} />}
      {cameraHint && <div className="story-camera-hint" role="alert"><span>Presiona Esc para controlar la cámara manualmente</span></div>}
      <div className="story-hud">
      <div className="story-top" inert={loading} aria-hidden={loading}>
         <nav className="story-scenarios story-glass" aria-label={ui.scenariosLabel}
            style={{ "--active-scenario-index": scenarios.indexOf(scenario), "--scenario-count": scenarios.length } as CSSProperties}>
            {loading && !introduction && <MenuSkeleton count={scenarios.length} />}
            <span className="story-scenario-highlight" aria-hidden="true" />
            {scenarios.map(entry =>
               <button key={entry.id} type="button" data-scenario-option={entry.id} aria-label={entry.name} title={entry.name} aria-pressed={scenarioId === entry.id}
                  style={{ "--tab-color": entry.color } as CSSProperties} onClick={() => chooseScenario(entry.id)}>
                  <ScenarioIcon kind={entry.icon} /><span className="story-scenario-label">{entry.menuLines.map(line => <span key={line}>{line}</span>)}</span>
               </button>
            )}
         </nav>
         <nav className="story-progress story-stage-selector story-glass" aria-label={ui.stagesLabel}>
            {loading && !introduction && <MenuSkeleton count={scenario.steps.length} />}
            <button className="story-stage-arrow" aria-label="Etapa anterior" title="Etapa anterior" disabled={stepIndex === 0} onClick={() => setStepId(scenario.steps[stepIndex - 1].id)}><ChevronLeft size={18} aria-hidden="true" /></button>
            <span className="story-stage-current" aria-live="polite" aria-atomic="true"><span>{stages[stageIndex].label}</span><span className="story-stage-count">{stepIndex + 1} {ui.ofLabel} {scenario.steps.length}</span></span>
            <ol>{scenario.steps.map((entry, index) => {
               const label = stages.find(stage => stage.id === entry.stageId)!.label;
               return <li key={entry.id}><button className="story-stage-dot" aria-label={`${label}: ${index + 1} ${ui.ofLabel} ${scenario.steps.length}`} title={label} aria-current={step.id === entry.id ? "step" : undefined} onClick={() => setStepId(entry.id)}><span aria-hidden="true" /></button></li>;
            })}</ol>
            <button className="story-stage-arrow" aria-label="Etapa siguiente" title="Etapa siguiente" disabled={stepIndex === scenario.steps.length - 1} onClick={() => setStepId(scenario.steps[stepIndex + 1].id)}><ChevronRight size={18} aria-hidden="true" /></button>
         </nav>
      </div>

      {introduction && <SensorIntroduction pageZoom={pageZoom} linkTarget={appVisible && !overlayOpen
         ? devicePreview ? "device" : "panel" : null} />}
      <section ref={dialogueRef} className="story-narrator story-glass" aria-label={ui.dialogueLabel}>
         <IntroductionLoadingStatus snapshot={loadingSnapshot} active={loading} progress={displayedProgress} />
         {narratorPortrait}
         <div className="story-narration" aria-live="polite" aria-atomic="true">
            <div className="story-speaker"><span>{speaker}</span><span className="story-dialogue-stage">{stages[stageIndex].label}</span></div>
            <div key={`${scenarioId}-${stepId}${pendingDialogue ? "-pending" : ""}`} className="story-dialogue"><DialogueText paragraphs={pendingDialogue ?? step.dialogue} /></div>
         </div>
         <div className="story-actions"><div><PrimaryButton variant="subtle" size="icon" aria-label={ui.backLabel} title={ui.backLabel} disabled={loading || stepIndex === 0} onClick={() => setStepId(scenario.steps[stepIndex - 1].id)}><ChevronLeft /></PrimaryButton><PrimaryButton className="story-next" disabled={loading || reviewRemaining > 0} onClick={advance} aria-label={loading ? `Cargando: ${Math.round(displayedProgress)}%` : nextLabel} title={loading ? loadingSnapshot.error ?? loadingSnapshot.label : nextLabel}>
            <span className="story-next-label">
               {/* Reserve the destination width so changing the label cannot reflow the dialogue. */}
               <span aria-hidden="true" className="story-next-label-size">{step.nextStepId ? ui.nextLabel : destinationLabel}</span>
               <span>{nextLabel}</span>
            </span>
            {loading ? <svg className="story-loading-ring" viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="11" /><circle cx="14" cy="14" r="11" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - displayedProgress} /></svg> : reviewRemaining > 0 ? <span className="story-review-count" role="timer" aria-label={`Disponible en ${reviewRemaining} segundos`}>{reviewRemaining}</span> : <ChevronRight aria-hidden="true" />}
         </PrimaryButton></div></div>
         {loading && loadingSnapshot.error && <p role="alert" className="story-loading-error">{loadingSnapshot.error} <button onClick={() => location.reload()}>Reintentar carga</button></p>}
      </section>
      </div>
      </div>
      <div className="story-app-backdrop" data-open={overlayOpen} aria-hidden="true" onClick={() => setAppMinimized(true)} />
      {devicePreview && <DevicePreview contentId={deviceContentId} size={appSize} minimized={appMinimized} onHidden={leavingPreview ? () => { setLeavingPreview(false); setAppMinimized(false); } : undefined} environment={portraitSettings} sceneKey={`${scenarioId}:${stepId}`}>
         {dashboardScenario && <FarmDashboardBridge deviceFrame scenario={dashboardScenario} step={stepId} previewOnly={no3D} useStoryTimeline visible={appVisible}
            cameraLighting={portraitSettings} onAdvance={step.nextStepId ? advance : undefined} />}
      </DevicePreview>}
      {!devicePreview && <aside ref={appPanelRef} className="story-app-panel story-glass" role={appOverlay ? "dialog" : "complementary"} aria-modal={overlayOpen || undefined} aria-label={showDashboard ? ui.appPreview.title : "Herramientas de escenarios"} aria-hidden={appMinimized} inert={appMinimized}>
         <header className="story-app-header">
            <div>{!production && <span>MODO DE PRUEBA</span>}<h2>{showDashboard ? ui.appPreview.title : "Herramientas de escenarios"}</h2></div>
         </header>
         <div id="story-app-content" className="story-app-content" aria-hidden={appMinimized} inert={appMinimized}>
            <div className="story-dashboard-mount" hidden={!showDashboard} data-drawer-hidden={appMinimized}>
               {dashboardScenario && <FarmDashboardBridge scenario={dashboardScenario} step={stepId} previewOnly={no3D} useStoryTimeline visible={appVisible}
                  cameraLighting={portraitSettings} onAdvance={step.nextStepId ? advance : undefined} />}
            </div>
            {!showDashboard && <ScenarioControlTools portraitDatabase={portraitDatabase} />}
         </div>
      </aside>}
      </div>
      {showResolutionPrompt && <ResolutionPrompt onChoose={choice => {
         useStorySession.setState({ resolutionChoice: choice });
         if (choice === "fit") onAutoZoom();
      }} />}
   </div>;
}
