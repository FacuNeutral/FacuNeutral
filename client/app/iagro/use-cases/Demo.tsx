import { staticCanvas } from "@/iagro/use-cases/staticCanvas";
import { lazy, Suspense, useState, type ReactNode } from "react";
import { initializeCanvasCache } from "./canvas/core/persistentSceneCache";
import { loadAppearanceSettings } from "./canvas/state/appearanceSettings";
import QuickRenderControls, { QuickRenderControlsTarget } from "./canvas/ui/QuickRenderControls";

const Simulation = lazy(async () => {
   void initializeCanvasCache();
   await loadAppearanceSettings();
   return import("./CanvasSimulation");
});

export default function Demo({ children, params }: { children?: ReactNode; params: URLSearchParams }) {
   const [target, setTarget] = useState<HTMLDivElement | null>(null);
   return <QuickRenderControlsTarget.Provider value={setTarget}>
      <Suspense fallback={<p role="status">Iniciando interfaz…</p>}>
         <Simulation params={params}>{children}</Simulation>
      </Suspense>
      {!staticCanvas && <QuickRenderControls target={target} />}
   </QuickRenderControlsTarget.Provider>;
}
