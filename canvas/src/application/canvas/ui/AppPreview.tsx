import { useState } from "react";
import { dashboard } from "@/application/app/main/config/dashboard";
import story from "../data/environment-story.json";
import FarmDashboardBridge from "./FarmDashboardBridge";
import DevicePreview from "./DevicePreview";
import DeveloperCredit from "./DeveloperCredit";
import { useScenarioControls } from "../state/scenarioControlsStore";
import "./environment-designer.css";
import "./app-preview.css";

export default function AppPreview() {
   const [size, setSize] = useState<"mobile" | "tablet">("mobile");
   const [minimized, setMinimized] = useState(false);
   const scenario = dashboard.initial.scenario;
   const entry = story.scenarios.find(item => item.id === scenario)!;
   const [step, setStep] = useState(entry.initialStepId);
   const next = entry.steps.find(item => item.id === step)?.nextStepId;
   const environment = useScenarioControls(state => state.database.profiles[scenario]);

   return <div className="app-preview" data-size={size}>
      <DevicePreview environment={environment} size={size} onSizeChange={setSize} minimized={minimized} onMinimize={setMinimized} sceneKey={`${scenario}:${step}`}>
         <FarmDashboardBridge scenario={scenario} step={step} previewOnly visible={!minimized} onAdvance={next ? () => setStep(next) : undefined} />
      </DevicePreview>
      <footer className="story-page-credit"><DeveloperCredit /></footer>
   </div>;
}
