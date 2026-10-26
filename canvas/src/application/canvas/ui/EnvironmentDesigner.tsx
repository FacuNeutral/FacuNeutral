import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Camera, Check, CloudLightning, Settings, Wheat, Maximize, Minimize, Minus, Plus, House, Smartphone, Tablet, PanelRightOpen } from "lucide-react";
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
   const [loading, setLoading] = useState(true);
   const [loadingFinishing, setLoadingFinishing] = useState(false);
   const onLoadingFinishing = useCallback(() => setLoadingFinishing(true), []);
   const onLoadingComplete = useCallback(() => setLoading(false), []);
   const [appSize, setAppSize] = useState<"mobile" | "tablet">("mobile");
   const [appMinimized, setAppMinimized] = useState(() => window.matchMedia("(max-width: 900px)").matches);
   const [fullscreen, setFullscreen] = useState(false);
   const [viewError, setViewError] = useState("");
   useEffect(() => {
      const update = () => setFullscreen(document.fullscreenElement === hostRef.current);
      document.addEventListener("fullscreenchange", update);
      return () => document.removeEventListener("fullscreenchange", update);
   }, []);
   const toggleFullscreen = async () => {
      setViewError("");
      try {
         if (document.fullscreenElement) await document.exitFullscreen();
         else await hostRef.current?.requestFullscreen();
      } catch { setViewError(ui.viewControls.fullscreenError); }
   };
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

   return <div ref={hostRef} className="environment-designer" data-loading={loading} data-loading-finishing={loadingFinishing} aria-busy={loading} data-app-size={appSize} data-app-minimized={appMinimized} style={{ "--story-accent": scenario.color } as CSSProperties}>
      <div className="story-workspace" inert={loading}>
      <div className="story-scene"><Canvas presentation showDiagnostics controlProfile={controlProfile} viewControlsRef={viewControls} onLoadingComplete={onLoadingComplete} onLoadingFinishing={onLoadingFinishing} /></div>
      <EnvironmentWeatherCard loading={loading} controlProfile={controlProfile} />
      <nav className="story-camera-tools story-glass" aria-label={ui.viewControls.label} aria-hidden={loading}>
         {loading && <MenuSkeleton layout="column" />}
         {appMinimized && <button aria-label={ui.appPreview.restore} title={ui.appPreview.restore} aria-expanded={false} aria-controls="story-app-content" onClick={() => setAppMinimized(false)}><PanelRightOpen size={18} /></button>}
         <button aria-label={fullscreen ? ui.viewControls.exitFullscreen : ui.viewControls.fullscreen} title={fullscreen ? ui.viewControls.exitFullscreen : ui.viewControls.fullscreen} onClick={() => void toggleFullscreen()}>{fullscreen ? <Minimize size={22} /> : <Maximize size={22} />}</button>
         <button aria-label={ui.viewControls.zoomIn} title={ui.viewControls.zoomIn} onClick={() => viewControls.current?.zoom(1.2)}><Plus size={26} /></button>
         <button aria-label={ui.viewControls.zoomOut} title={ui.viewControls.zoomOut} onClick={() => viewControls.current?.zoom(1 / 1.2)}><Minus size={26} /></button>
         <button aria-label={ui.viewControls.reset} title={ui.viewControls.reset} onClick={() => viewControls.current?.reset()}><House size={22} /></button>
      </nav>
      {viewError && <p className="story-view-error" role="status">{viewError}</p>}
      <div className="story-hud" aria-hidden={loading}>
      <div className="story-top">
         <nav className="story-scenarios story-glass" aria-label={ui.scenariosLabel}>
            {loading && <MenuSkeleton />}
            {scenarios.map(entry => {
               const Icon = scenarioIcons[entry.icon as keyof typeof scenarioIcons] ?? Settings;
               return <button key={entry.id} style={{ "--tab-color": entry.color } as CSSProperties} aria-pressed={scenarioId === entry.id} onClick={() => chooseScenario(entry.id)}><Icon size={28} strokeWidth={1.6} /><span>{entry.name}</span></button>;
            })}
         </nav>
         <div className="story-progress story-glass" style={{ "--stage-count": scenario.steps.length, "--stage-progress": `${scenario.steps.length > 1 ? stepIndex / (scenario.steps.length - 1) * 100 : 0}%` } as CSSProperties}>
            {loading && <MenuSkeleton count={scenario.steps.length} />}
            <ol aria-label={ui.stagesLabel}>{scenario.steps.map((entry, index) => {
               const label = stages.find(stage => stage.id === entry.stageId)!.label;
               return <li key={entry.id}><button aria-current={step.id === entry.id ? "step" : undefined} className={index < stepIndex ? "is-complete" : undefined} onClick={() => setStepId(entry.id)}><span className="story-stage-node"><i className="story-stage-trail" aria-hidden="true" /><span className="story-stage-number">{index + 1}</span><Check className="story-stage-check" size={16} aria-hidden="true" /></span><span className="story-stage-label">{label}</span></button></li>;
            })}</ol>
         </div>
      </div>


      <section className="story-narrator story-glass" aria-label={ui.dialogueLabel}>
         {loading && <MenuSkeleton layout="dialogue" />}
         <div className="story-portrait"><span className="story-portrait-trail" aria-hidden="true" /><div className="story-portrait-mask"><img src={farmerPhoto} alt={narrator.portraitAlt} /></div></div>
         <div className="story-narration" aria-live="polite" aria-atomic="true">
            <div className="story-speaker"><span>{narrator.name}</span><span className="story-dialogue-stage">{stages[stageIndex].label}</span></div>
            <div key={`${scenarioId}-${stepId}`} className="story-dialogue">{step.dialogue.map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div>
         </div>
         <div className="story-actions"><div><PrimaryButton variant="subtle" size="icon" aria-label={ui.backLabel} title={ui.backLabel} disabled={stepIndex === 0} onClick={() => setStepId(scenario.steps[stepIndex - 1].id)}><ChevronLeft /></PrimaryButton><PrimaryButton onClick={advance} aria-label={nextDescription === ui.nextLabel ? ui.nextLabel : `${ui.nextLabel}: ${nextDescription}`} title={nextDescription}>{ui.nextLabel}<ChevronRight /></PrimaryButton></div></div>
      </section>
      </div>
      </div>
      <aside className="story-app-panel story-glass" aria-label="Herramientas de escenarios" aria-hidden={loading || appMinimized} inert={loading || appMinimized}>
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
      <div className="story-section-navigation" inert={loading} aria-hidden={loading}>{children}</div>
   </div>;
}
