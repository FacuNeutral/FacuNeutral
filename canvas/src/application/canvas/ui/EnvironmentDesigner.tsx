import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Minus, Plus, House, Smartphone, Tablet, PanelRightOpen } from "lucide-react";
import { PrimaryButton } from "@/components/ui/primary-button";
import ScenarioPortrait from "./ScenarioPortrait";
import { resolveReducedPortrait } from "@/assets/images/chat/farmer-v1/resource";
import { portraitResource, scenarioPortrait } from "../data/portraitAnimations";
import { usePortraitDatabase } from "../state/portraitAnimations";
import story from "../data/environment-story.json";
import { lazy, Suspense } from "react";
import { useQuickRenderSettings } from "../state/quickRenderSettings";
import DeveloperCredit from "./DeveloperCredit";
import EnvironmentWeatherCard from "./EnvironmentWeatherCard";
import ScenarioControlTools from "./ScenarioControlTools";
import SensorIntroduction, { IntroductionLoadingStatus } from "./SensorIntroduction";
import { useScenarioControls } from "../state/scenarioControlsStore";
import { CONTROL_IDS, type ControlId } from "../data/scenarioControls";
import { INITIAL } from "../core/loadingContext";
import type { CanvasViewControls } from "../core/CanvasViewport";
import "./environment-designer.css";

const { scenarios, stages, ui } = story;
const Canvas = lazy(() => import("../Canvas"));

/** Decorative pointer feedback stays outside the application preview. */
function ScenarioPointer() {
   const effect = useRef<HTMLDivElement>(null);
   useEffect(() => {
      const root = effect.current!;
      const host = root.parentElement!;
      const ring = root.querySelector<HTMLElement>(".story-pointer-ring")!;
      const burst = root.querySelector<HTMLElement>(".story-pointer-burst")!;
      let pulse: Animation | undefined;
      const hide = () => { root.dataset.visible = "false"; pulse?.cancel(); };
      const move = (event: PointerEvent) => {
         const target = event.target;
         if (event.pointerType !== "mouse" || !(target instanceof Element) || target.closest(".story-app-panel, iframe")) {
            hide(); return;
         }
         const bounds = host.getBoundingClientRect();
         ring.style.left = `${event.clientX - bounds.left}px`;
         ring.style.top = `${event.clientY - bounds.top}px`;
         root.dataset.visible = "true";
      };
      const click = (event: PointerEvent) => {
         move(event);
         if (root.dataset.visible !== "true" || event.button !== 0) return;
         burst.style.left = ring.style.left;
         burst.style.top = ring.style.top;
         pulse?.cancel();
         const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
         pulse = burst.animate([
            { opacity: 1, transform: "translate(-50%, -50%) scale(1)", filter: "brightness(2) drop-shadow(0 0 5px currentColor)" },
            { opacity: 0, transform: `translate(-50%, -50%) scale(${reduced ? 1 : 2.8})`, filter: "brightness(1) drop-shadow(0 0 1px currentColor)" },
         ], { duration: reduced ? 150 : 380, easing: "cubic-bezier(.16, 1, .3, 1)" });
      };
      host.addEventListener("pointermove", move);
      host.addEventListener("pointerover", move);
      host.addEventListener("pointerdown", click);
      host.addEventListener("pointerleave", hide);
      window.addEventListener("blur", hide);
      return () => {
         host.removeEventListener("pointermove", move);
         host.removeEventListener("pointerover", move);
         host.removeEventListener("pointerdown", click);
         host.removeEventListener("pointerleave", hide);
         window.removeEventListener("blur", hide);
         pulse?.cancel();
      };
   }, []);
   return <div ref={effect} className="story-pointer-effect" data-visible="false" aria-hidden="true">
      {["ring", "burst"].map(kind => <svg key={kind} className={`story-pointer-${kind}`} width="48" height="48" viewBox="0 0 48 48"><circle cx="24" cy="24" r="18" pathLength="100" /></svg>)}
   </div>;
}

/** Reveal the complete message in reading order while preserving its layout. */
function DialogueText({ paragraphs }: { paragraphs: string[] }) {
   const characters = paragraphs.map(paragraph => Array.from(paragraph));
   const total = characters.reduce((count, paragraph) => count + paragraph.length, 0);
   return <>{characters.map((paragraph, paragraphIndex) => {
      const offset = characters.slice(0, paragraphIndex).reduce((count, previous) => count + previous.length, 0);
      return <p key={paragraphIndex}>
         <span className="sr-only">{paragraphs[paragraphIndex]}</span>
         <span aria-hidden="true">{paragraph.map((character, index) => <span key={index} className="story-dialogue-character" style={{ animationDelay: `${(offset + index + 1) / total * 499}ms` }}>{character}</span>)}</span>
      </p>;
   })}</>;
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

function MenuSkeleton({ layout = "row", count = 4 }: { layout?: "row" | "column" | "dialogue" | "app"; count?: number }) {
   return <div className={`story-menu-skeleton story-menu-skeleton--${layout}`} style={{ "--skeleton-count": count } as CSSProperties} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => <div className="story-skeleton-item" key={index}><i /><span /><span /></div>)}
   </div>;
}

/** Story navigation previews saved control profiles without rewriting the authored farm. */
export default function EnvironmentDesigner({ children }: { children?: ReactNode }) {
   const no3D = useQuickRenderSettings(state => state.sceneMode === "off");
   const { database: portraitDatabase } = usePortraitDatabase();
   const controlProfile = useScenarioControls(state => state.database.selected);
   const portraitSettings = useScenarioControls(state => state.database.profiles[state.database.selected]);
   const controlsLoaded = useScenarioControls(state => state.loaded);
   const portrait = useMemo(() => scenarioPortrait(portraitDatabase, portraitSettings.portraitCharacter, portraitSettings.portraitAnimation), [portraitDatabase, portraitSettings.portraitCharacter, portraitSettings.portraitAnimation]);
   const farmerPortrait = useMemo(() => portraitResource(portrait.playback, resolveReducedPortrait), [portrait]);
   const viewControls = useRef<CanvasViewControls>(null);
   const hostRef = useRef<HTMLDivElement>(null);
   const appPanelRef = useRef<HTMLElement>(null);
   const dialogueRef = useRef<HTMLElement>(null);
   const cameraToolsRef = useRef<HTMLElement>(null);
   const [hostSize, setHostSize] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
   const [sceneLoading, setLoading] = useState(true);
   const loading = !no3D && sceneLoading;
   const [loadingSnapshot, setLoadingSnapshot] = useState(INITIAL);
   const [started, setStarted] = useState(() => {
      try { return localStorage.getItem("poultry-track:story-started") === "true"; } catch { return false; }
   });
   useEffect(() => useQuickRenderSettings.subscribe((state, previous) => {
      if (state.sceneMode === "off" && previous.sceneMode !== "off") { setLoading(true); setLoadingSnapshot(INITIAL); }
   }), []);
   const onLoadingComplete = useCallback(() => setLoading(false), []);
   const [scenarioId, setScenarioId] = useState(story.initialScenarioId);
   const scenario = scenarios.find(entry => entry.id === scenarioId)!;
   const [stepId, setStepId] = useState(scenario.initialStepId);
   const introduction = scenarioId === "system" && stepId === scenario.initialStepId;
   const [appLaunched, setAppLaunched] = useState(false);
   const [appSize, setAppSize] = useState<"mobile" | "tablet">("mobile");
   const [appMinimizedByUser, setAppMinimized] = useState(true);
   const appLocked = introduction || !appLaunched;
   const appMinimized = appLocked || appMinimizedByUser;
   const appWidth = appSize === "tablet" ? 768 : 390;
   // Preserve the selected preview width and at least 500px for the farm HUD.
   const appOverlay = hostSize.width < appWidth + 536 || hostSize.height < 480;
   // Match the HUD's compact breakpoint after reserving the dock and camera rail.
   const hudInset = appOverlay || appMinimized ? (hostSize.width <= 600 ? 60 : 72) : appWidth + 118;
   const hudWidth = hostSize.width - hudInset;
   const compactHud = hudWidth <= 760;
   const overlayOpen = appOverlay && !appMinimized && !loading;
   useEffect(() => {
      if (!hostRef.current) return;
      const observer = new ResizeObserver(([entry]) => setHostSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
      observer.observe(hostRef.current);
      return () => observer.disconnect();
   }, []);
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
      if (!overlayOpen || !appPanelRef.current) return;
      const panel = appPanelRef.current;
      const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const focusable = () => Array.from(panel.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), select:not(:disabled), input:not(:disabled), textarea:not(:disabled), [tabindex="0"]')).filter(element => element.getClientRects().length > 0);
      focusable()[0]?.focus();
      const onKeyDown = (event: KeyboardEvent) => {
         if (event.key === "Escape") {
            event.preventDefault();
            setAppMinimized(true);
         } else if (event.key === "Tab") {
            const elements = focusable();
            const first = elements[0], last = elements.at(-1);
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
   }, [overlayOpen]);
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
      if (controlsLoaded && CONTROL_IDS.includes(scenarioId as ControlId) && useScenarioControls.getState().database.selected !== scenarioId) {
         useScenarioControls.getState().select(scenarioId as ControlId);
      }
   }, [scenarioId, controlsLoaded]);
   const step = scenario.steps.find(entry => entry.id === stepId)!;
   const stepIndex = scenario.steps.indexOf(step);
   const stageIndex = stages.findIndex(entry => entry.id === step.stageId);
   const chooseScenario = (id: string) => {
      const next = scenarios.find(entry => entry.id === id)!;
      setScenarioId(next.id);
      setStepId(next.initialStepId);
      if (CONTROL_IDS.includes(id as ControlId)) useScenarioControls.getState().select(id as ControlId);
   };
   const advance = () => {
      if (loading) return;
      if (introduction || !appLaunched) {
         setAppLaunched(true);
         setAppSize("mobile");
         setAppMinimized(false);
      }
      setStarted(true);
      try { localStorage.setItem("poultry-track:story-started", "true"); } catch { /* Navigation works without storage. */ }
      if (step.nextStepId) setStepId(step.nextStepId);
      else chooseScenario(scenario.nextScenarioId ?? story.initialScenarioId);
   };
   const nextDescription = step.nextStepId ? ui.nextLabel : scenario.nextScenarioId ? ui.nextScenarioLabel : ui.restartLabel;
   const nextLabel = loading ? "Cargando" : started ? ui.nextLabel : "Comenzar";
   const progress = loading ? Math.max(0, Math.min(100, loadingSnapshot.progress)) : 100;

   return <div ref={hostRef} className="environment-designer" data-introduction={introduction} data-scenario={scenario.id} data-hud-layout={compactHud ? "compact" : "regular"} data-loading={loading} aria-busy={loading} data-app-size={appSize} data-app-layout={appOverlay ? "overlay" : "docked"} data-app-minimized={appMinimized} style={{ "--app-preview-width": `${appWidth}px`, "--story-hud-inset": `${hudInset}px` } as CSSProperties}>
      <ScenarioPointer />
      <div className="story-workspace" inert={overlayOpen}>
      <div className="story-scene">{no3D ? <div className="canvas-ui-only" role="status">Vista de interfaz · 3D desactivado</div> : <Suspense fallback={null}><Canvas inlineLoading onLoadingProgress={setLoadingSnapshot} presentation showDiagnostics controlProfile={controlProfile} viewControlsRef={viewControls} onLoadingComplete={onLoadingComplete} /></Suspense>}</div>
      <EnvironmentWeatherCard loading={loading} controlProfile={controlProfile} />
      <nav ref={cameraToolsRef} className="story-camera-tools story-glass" style={{ "--camera-button-count": appMinimized ? 4 : 3 } as CSSProperties} aria-label={ui.viewControls.label} inert={loading} aria-hidden={loading}>
         {loading && <MenuSkeleton layout="column" count={appMinimized ? 4 : 3} />}
         {appMinimized && <button disabled={appLocked} aria-label={ui.appPreview.restore} title={appLocked ? "Comienza el recorrido para abrir la aplicación" : ui.appPreview.restore} aria-expanded={false} aria-controls="story-app-content" onClick={() => { if (!appLocked) setAppMinimized(false); }}><PanelRightOpen size={18} /></button>}
         <button aria-label={ui.viewControls.zoomIn} title={ui.viewControls.zoomIn} onClick={() => viewControls.current?.zoom(1.2)}><Plus size={26} /></button>
         <button aria-label={ui.viewControls.zoomOut} title={ui.viewControls.zoomOut} onClick={() => viewControls.current?.zoom(1 / 1.2)}><Minus size={26} /></button>
         <button aria-label={ui.viewControls.reset} title={ui.viewControls.reset} onClick={() => viewControls.current?.reset()}><House size={22} /></button>
      </nav>
      <div className="story-hud">
      <div className="story-top" inert={loading} aria-hidden={loading}>
         <nav className="story-scenarios story-glass" style={{ "--active-scenario-index": scenarios.indexOf(scenario), "--scenario-count": scenarios.length } as CSSProperties} aria-label={ui.scenariosLabel}>
            {loading && !introduction && <MenuSkeleton count={scenarios.length} />}
            <span className="story-scenario-highlight" aria-hidden="true" />
            {scenarios.map(entry => <button key={entry.id} style={{ "--tab-color": entry.color } as CSSProperties} aria-pressed={scenarioId === entry.id} onClick={() => chooseScenario(entry.id)}>{loading && introduction && entry.id !== "system" && <MenuSkeleton count={1} />}<ScenarioIcon kind={entry.icon} /><span className="story-scenario-label">{entry.menuLines.map((line, index) => <span key={line}>{index > 0 && <span className="sr-only"> </span>}{line}</span>)}</span></button>)}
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

      {introduction && <SensorIntroduction />}
      <section ref={dialogueRef} className="story-narrator story-glass" aria-label={ui.dialogueLabel}>
         {loading && <IntroductionLoadingStatus snapshot={loadingSnapshot} />}
         <ScenarioPortrait transitionKey={controlProfile} characterId={portrait.character.id} resource={farmerPortrait} alt={portrait.character.name} paused={false} weather={portraitSettings.portraitEvent} hour={portraitSettings.hour} hourTransitionSeconds={portraitSettings.hourTransitionSeconds} tint={portraitSettings.portraitTint} tintIntensity={portraitSettings.portraitTintIntensity} skyWeather={portraitSettings.weather} tintColors={portraitSettings.portraitTintColors} />
         <div className="story-narration" aria-live="polite" aria-atomic="true">
            <div className="story-speaker"><span>{portrait.character.name === "dev" ? "Desarrollador de Software" : portrait.character.name}</span><span className="story-dialogue-stage">{stages[stageIndex].label}</span></div>
            <div key={`${scenarioId}-${stepId}`} className="story-dialogue"><DialogueText paragraphs={step.dialogue} /></div>
         </div>
         <div className="story-actions"><div><PrimaryButton variant="subtle" size="icon" aria-label={ui.backLabel} title={ui.backLabel} disabled={loading || stepIndex === 0} onClick={() => setStepId(scenario.steps[stepIndex - 1].id)}><ChevronLeft /></PrimaryButton><PrimaryButton className="story-next" disabled={loading} onClick={advance} aria-label={loading ? `Cargando: ${Math.round(progress)}%` : nextLabel} title={loading ? loadingSnapshot.error ?? loadingSnapshot.label : nextDescription} style={{ "--story-load-progress": `${progress}%` } as CSSProperties}>
            {loading && <span className="story-next-fill" aria-hidden="true" />}
            <span className="story-next-label">{nextLabel}</span>
            {loading ? <svg className="story-loading-ring" viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="11" /><circle cx="14" cy="14" r="11" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - progress} /></svg> : <ChevronRight aria-hidden="true" />}
         </PrimaryButton></div></div>
         {loading && loadingSnapshot.error && <p role="alert" className="story-loading-error">{loadingSnapshot.error} <button onClick={() => location.reload()}>Reintentar carga</button></p>}
      </section>
      </div>
      </div>
      <div className="story-app-backdrop" data-open={overlayOpen} aria-hidden="true" onClick={() => setAppMinimized(true)} />
      <aside ref={appPanelRef} className="story-app-panel story-glass" role={appOverlay ? "dialog" : "complementary"} aria-modal={overlayOpen || undefined} aria-label="Herramientas de escenarios" aria-hidden={loading || appMinimized} inert={loading || appMinimized}>
         {loading && <MenuSkeleton layout="app" />}
         <header className="story-app-header">
            <div><span>MODO DE PRUEBA</span><h2>Herramientas de escenarios</h2></div>
            <button aria-label={ui.appPreview.minimize} title={ui.appPreview.minimize} aria-expanded={!appMinimized} aria-controls="story-app-content" onClick={() => setAppMinimized(true)}><Minus size={18} /></button>
         </header>
         <div id="story-app-content" className="story-app-content" aria-hidden={appMinimized} inert={appMinimized}>
            <div className="story-app-sizes" role="group" aria-label={ui.appPreview.sizesLabel}>
               <button aria-pressed={appSize === "mobile"} onClick={() => setAppSize("mobile")}><Smartphone size={16} />{ui.appPreview.mobile}<span>390</span></button>
               <button aria-pressed={appSize === "tablet"} onClick={() => setAppSize("tablet")}><Tablet size={16} />{ui.appPreview.tablet}<span>768</span></button>
            </div>
            {appLaunched && <ScenarioControlTools portraitDatabase={portraitDatabase} />}
            <footer className="story-app-credit"><DeveloperCredit /></footer>
         </div>
      </aside>
      <div className="story-section-navigation" inert={loading || overlayOpen} aria-hidden={loading || overlayOpen}>{children}</div>
   </div>;
}
