import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Camera, CloudLightning, Settings, Wheat, Minus, Plus, House, Smartphone, Tablet, PanelRightOpen } from "lucide-react";
import { PrimaryButton } from "@/components/ui/primary-button";
import farmerPhoto from "@/assets/images/farmer-photo.png";
import story from "../data/environment-story.json";
import Canvas from "../Canvas";
import DeveloperCredit from "./DeveloperCredit";
import EnvironmentWeatherCard from "./EnvironmentWeatherCard";
import ScenarioControlTools from "./ScenarioControlTools";
import { useScenarioControls } from "../state/scenarioControlsStore";
import { CONTROL_IDS, type ControlId } from "../data/scenarioControls";
import type { CanvasViewControls } from "../core/CanvasViewport";
import "./environment-designer.css";

const scenarioIcons = { storm: CloudLightning, camera: Camera, supplies: Wheat, system: Settings };
const { scenarios, stages, ui, narrator } = story;

function MenuSkeleton({ layout = "row", count = 4 }: { layout?: "row" | "column" | "dialogue" | "app"; count?: number }) {
   return <div className={`story-menu-skeleton story-menu-skeleton--${layout}`} style={{ "--skeleton-count": count } as CSSProperties} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => <div className="story-skeleton-item" key={index}><i /><span /><span /></div>)}
   </div>;
}

/** Story navigation previews saved control profiles without rewriting the authored farm. */
export default function EnvironmentDesigner({ children }: { children?: ReactNode }) {
   const controlProfile = useScenarioControls(state => state.database.selected);
   const viewControls = useRef<CanvasViewControls>(null);
   const hostRef = useRef<HTMLDivElement>(null);
   const appPanelRef = useRef<HTMLElement>(null);
   const dialogueRef = useRef<HTMLElement>(null);
   const [hostSize, setHostSize] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
   const [loading, setLoading] = useState(true);
   const [loadingFinishing, setLoadingFinishing] = useState(false);
   const onLoadingFinishing = useCallback(() => setLoadingFinishing(true), []);
   const onLoadingComplete = useCallback(() => setLoading(false), []);
   const [appSize, setAppSize] = useState<"mobile" | "tablet">("mobile");
   const [appMinimized, setAppMinimized] = useState(() => window.matchMedia("(max-width: 900px)").matches);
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
      const observer = new ResizeObserver(([entry]) => {
         host.style.setProperty("--story-dialogue-height", `${entry.borderBoxSize[0]?.blockSize ?? entry.target.getBoundingClientRect().height}px`);
      });
      observer.observe(dialogueRef.current);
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
   const [scenarioId, setScenarioId] = useState(story.initialScenarioId);
   const scenario = scenarios.find(entry => entry.id === scenarioId)!;
   const [stepId, setStepId] = useState(scenario.initialStepId);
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
      if (step.nextStepId) setStepId(step.nextStepId);
      else chooseScenario(scenario.nextScenarioId ?? scenarios[0].id);
   };
   const nextDescription = step.nextStepId ? ui.nextLabel : scenario.nextScenarioId ? ui.nextScenarioLabel : ui.restartLabel;

   return <div ref={hostRef} className="environment-designer" data-hud-layout={compactHud ? "compact" : "regular"} data-loading={loading} data-loading-finishing={loadingFinishing} aria-busy={loading} data-app-size={appSize} data-app-layout={appOverlay ? "overlay" : "docked"} data-app-minimized={appMinimized} style={{ "--story-accent": scenario.color, "--app-preview-width": `${appWidth}px`, "--story-hud-inset": `${hudInset}px` } as CSSProperties}>
      <div className="story-workspace" inert={loading || overlayOpen}>
      <div className="story-scene"><Canvas presentation showDiagnostics controlProfile={controlProfile} viewControlsRef={viewControls} onLoadingComplete={onLoadingComplete} onLoadingFinishing={onLoadingFinishing} /></div>
      <EnvironmentWeatherCard loading={loading} controlProfile={controlProfile} />
      <nav className="story-camera-tools story-glass" style={{ "--camera-button-count": appMinimized ? 4 : 3 } as CSSProperties} aria-label={ui.viewControls.label} aria-hidden={loading}>
         {loading && <MenuSkeleton layout="column" count={appMinimized ? 4 : 3} />}
         {appMinimized && <button aria-label={ui.appPreview.restore} title={ui.appPreview.restore} aria-expanded={false} aria-controls="story-app-content" onClick={() => setAppMinimized(false)}><PanelRightOpen size={18} /></button>}
         <button aria-label={ui.viewControls.zoomIn} title={ui.viewControls.zoomIn} onClick={() => viewControls.current?.zoom(1.2)}><Plus size={26} /></button>
         <button aria-label={ui.viewControls.zoomOut} title={ui.viewControls.zoomOut} onClick={() => viewControls.current?.zoom(1 / 1.2)}><Minus size={26} /></button>
         <button aria-label={ui.viewControls.reset} title={ui.viewControls.reset} onClick={() => viewControls.current?.reset()}><House size={22} /></button>
      </nav>
      <div className="story-hud" aria-hidden={loading}>
      <div className="story-top">
         <nav className="story-scenarios story-glass" aria-label={ui.scenariosLabel}>
            {loading && <MenuSkeleton />}
            {scenarios.map(entry => {
               const Icon = scenarioIcons[entry.icon as keyof typeof scenarioIcons] ?? Settings;
               return <button key={entry.id} style={{ "--tab-color": entry.color } as CSSProperties} aria-pressed={scenarioId === entry.id} onClick={() => chooseScenario(entry.id)}><Icon size={28} strokeWidth={1.6} /><span>{entry.name}</span></button>;
            })}
         </nav>
         <nav className="story-progress story-stage-selector story-glass" aria-label={ui.stagesLabel}>
            {loading && <MenuSkeleton count={scenario.steps.length} />}
            <button className="story-stage-arrow" aria-label="Etapa anterior" title="Etapa anterior" disabled={stepIndex === 0} onClick={() => setStepId(scenario.steps[stepIndex - 1].id)}><ChevronLeft size={18} aria-hidden="true" /></button>
            <span className="story-stage-current" aria-live="polite" aria-atomic="true"><span>{stages[stageIndex].label}</span><span className="story-stage-count">{stepIndex + 1} {ui.ofLabel} {scenario.steps.length}</span></span>
            <ol>{scenario.steps.map((entry, index) => {
               const label = stages.find(stage => stage.id === entry.stageId)!.label;
               return <li key={entry.id}><button className="story-stage-dot" aria-label={`${label}: ${index + 1} ${ui.ofLabel} ${scenario.steps.length}`} title={label} aria-current={step.id === entry.id ? "step" : undefined} onClick={() => setStepId(entry.id)}><span aria-hidden="true" /></button></li>;
            })}</ol>
            <button className="story-stage-arrow" aria-label="Etapa siguiente" title="Etapa siguiente" disabled={stepIndex === scenario.steps.length - 1} onClick={() => setStepId(scenario.steps[stepIndex + 1].id)}><ChevronRight size={18} aria-hidden="true" /></button>
         </nav>
      </div>


      <section ref={dialogueRef} className="story-narrator story-glass" aria-label={ui.dialogueLabel}>
         {loading && <MenuSkeleton layout="dialogue" />}
         <div className="story-portrait"><span className="story-portrait-trail" aria-hidden="true" /><div className="story-portrait-mask"><img src={farmerPhoto} alt={narrator.portraitAlt} /></div></div>
         <div className="story-narration" aria-live="polite" aria-atomic="true">
            <div className="story-speaker"><span>{narrator.name}</span><span className="story-dialogue-stage">{stages[stageIndex].label}</span></div>
            <div key={`${scenarioId}-${stepId}`} className="story-dialogue">{step.dialogue.map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div>
         </div>
         <div className="story-actions"><div><PrimaryButton variant="subtle" size="icon" aria-label={ui.backLabel} title={ui.backLabel} disabled={stepIndex === 0} onClick={() => setStepId(scenario.steps[stepIndex - 1].id)}><ChevronLeft /></PrimaryButton><PrimaryButton className="story-next" onClick={advance} aria-label={nextDescription === ui.nextLabel ? ui.nextLabel : `${ui.nextLabel}: ${nextDescription}`} title={nextDescription}><span className="story-next-label">{ui.nextLabel}</span><ChevronRight aria-hidden="true" /></PrimaryButton></div></div>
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
            <ScenarioControlTools />
            <footer className="story-app-credit"><DeveloperCredit /></footer>
         </div>
      </aside>
      <div className="story-section-navigation" inert={loading || overlayOpen} aria-hidden={loading || overlayOpen}>{children}</div>
   </div>;
}
