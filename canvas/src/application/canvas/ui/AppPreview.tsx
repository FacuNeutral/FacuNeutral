import { useState, type ReactNode } from "react";
import { Minus, PanelRightOpen, Smartphone, Tablet } from "lucide-react";
import { dashboard, scenarioId, type DashboardScenario } from "@/application/app/main/config/dashboard";
import story from "../data/environment-story.json";
import DeveloperCredit from "./DeveloperCredit";
import FarmDashboardBridge from "./FarmDashboardBridge";
import "./environment-designer.css";
import "./app-preview.css";

const labels = story.ui.appPreview;

export default function AppPreview({ children }: { children: ReactNode }) {
   const [size, setSize] = useState<"mobile" | "tablet">("mobile");
   const [minimized, setMinimized] = useState(false);
   const [scenario, setScenario] = useState(dashboard.initial.scenario);
   const entry = story.scenarios.find(item => item.id === scenario)!;
   const [step, setStep] = useState(entry.initialStepId);
   const next = entry.steps.find(item => item.id === step)?.nextStepId;
   const toggleLabel = minimized ? "Mostrar app" : "Minimizar app";

   return <div className="app-preview" data-size={size}>
      {children}
      <aside className="story-app-panel story-glass" data-minimized={minimized} aria-label="Vista de prueba de la app">
         <header className="story-app-header">
            {!minimized && <div><span>MODO DE PRUEBA</span><h2>App</h2></div>}
            <button type="button" aria-label={toggleLabel} title={toggleLabel} aria-expanded={!minimized} aria-controls="app-preview-content" onClick={() => setMinimized(!minimized)}>
               {minimized ? <PanelRightOpen size={18} /> : <Minus size={18} />}
            </button>
         </header>
         <div id="app-preview-content" className="story-app-content" hidden={minimized}>
            <div className="story-app-sizes" role="group" aria-label={labels.sizesLabel}>
               <button type="button" aria-pressed={size === "mobile"} onClick={() => setSize("mobile")}><Smartphone size={16} />{labels.mobile}<span>390</span></button>
               <button type="button" aria-pressed={size === "tablet"} onClick={() => setSize("tablet")}><Tablet size={16} />{labels.tablet}<span>768</span></button>
            </div>
            <div className="app-preview-timeline">
               <label>Escenario<select aria-label="Escenario" value={scenario} onChange={event => {
                  const id = event.currentTarget.value as DashboardScenario;
                  setScenario(id);
                  setStep(story.scenarios.find(item => item.id === id)!.initialStepId);
               }}>
                  {story.scenarios.filter(item => scenarioId.safeParse(item.id).success).map(item => <option key={item.id} value={item.id}>{item.shortName}</option>)}
               </select></label>
               <label>Etapa<select aria-label="Etapa" value={step} onChange={event => setStep(event.currentTarget.value)}>
                  {entry.steps.map(item => <option key={item.id} value={item.id}>{story.stages.find(stage => stage.id === item.stageId)?.label}</option>)}
               </select></label>
            </div>
            <div className="app-preview-mount" data-app-mount>
               <FarmDashboardBridge scenario={scenario} step={step} previewOnly visible={!minimized} onAdvance={next ? () => setStep(next) : undefined} />
            </div>
            <footer className="story-app-credit"><DeveloperCredit /></footer>
         </div>
      </aside>
   </div>;
}
