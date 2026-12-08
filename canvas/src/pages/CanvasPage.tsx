//* @type Page
//* @context Canvas
//* @utility Root canvas sections; VITE_PRODUCTION opens the presentation-only environment simulator.

import { lazy, Suspense, useEffect, useLayoutEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { debugRepository } from "@/application/canvas/development/debug/debugRepository";
import CanvasDebugSettingsProvider from "@/application/canvas/development/debug/CanvasDebugSettingsProvider";
import EnvironmentDesigner from "@/application/canvas/ui/EnvironmentDesigner";
import AppPreview from "@/application/canvas/ui/AppPreview";
import CanvasSectionMenu, { type CanvasSection } from "@/application/canvas/ui/CanvasSectionMenu";
import PortfolioNavigation from "@/application/canvas/ui/PortfolioNavigation";
import PortfolioOverview from "@/application/canvas/ui/PortfolioOverview";
import { resolvePortfolioView } from "@/application/canvas/data/portfolioProjects";
import { useEditorStore } from "@/zustand/editor/editor.store";
import { useAdminMode } from "@/zustand/adminMode";
import PersistentCanvasProvider from "@/application/canvas/core/PersistentCanvasProvider";
import { PersistentViewportContext } from "@/application/canvas/core/persistentViewportContext";
import { useQuickRenderSettings } from "@/application/canvas/state/quickRenderSettings";
import { MAX_CANVAS_WIDTH } from "@/application/canvas/core/canvasResolution";

const CanvasSandBox = lazy(() => import("@/application/canvas/development/CanvasSandBox"));
const CanvasDebugMode = lazy(() => import("@/application/canvas/development/debug/CanvasDebugMode"));
const ModelTestLab = lazy(() => import("@/application/canvas/development/ModelTestLab"));
const ScenarioEditor = lazy(() => import("@/application/canvas/ui/ScenarioEditor"));

const IS_PRODUCTION = import.meta.env.VITE_PRODUCTION?.toLowerCase() === "true";
const PortraitAnimationLab = lazy(() => import("@/application/canvas/development/PortraitAnimationLab"));
export default function CanvasPage() {
   const [params] = useSearchParams();
   const destination = params.get("portfolio");
   const { project, section: projectSection, isSimulation } = resolvePortfolioView(params);
   const no3D = useQuickRenderSettings(state => state.sceneMode === "off");
   const adminMode = useAdminMode(state => state.enabled);
   const [autoZoom, setAutoZoom] = useState(false);
   const [pageZoom, setPageZoom] = useState(1);
   useLayoutEffect(() => {
      if (!autoZoom) return;
      const update = () => setPageZoom(Math.max(1, document.documentElement.clientWidth / MAX_CANVAS_WIDTH));
      update();
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
   }, [autoZoom]);
   const [section, setSection] = useState<CanvasSection>(() => {
      if (IS_PRODUCTION) return "designer";
      if (new URLSearchParams(window.location.search).has("portraitLab")) return "portraits";
      if (new URLSearchParams(window.location.search).has("labModel")) return "lab";
      const requested = new URLSearchParams(window.location.search).get("canvasSection");
      if (["designer", "editor", "sandbox", "lab", "debug", "portraits", "app"].includes(requested)) return requested as CanvasSection;
      if (!isSimulation || params.has("portfolio")) return "designer";
      try {
         const saved = localStorage.getItem("poultry-track:canvas-section");
         if (saved === "editor" || saved === "sandbox" || saved === "lab" || saved === "debug" || saved === "portraits" || saved === "app") return saved;
      } catch { /* Storage may be unavailable. */ }
      return "designer";
   });
   const scene = useEditorStore(s => s.db.scenarios.find(entry => entry.id === "main-3")!);
   const editing = useEditorStore(s => s.editing);
   useEffect(() => { if (!IS_PRODUCTION) void useEditorStore.getState().load(); }, []);
   useEffect(() => {
      if (IS_PRODUCTION) return;
      useEditorStore.getState().set({ editing: section === "editor" });
      try { localStorage.setItem("poultry-track:canvas-section", section); } catch { /* Storage may be unavailable. */ }
   }, [section]);
   const changeSection = async (next: CanvasSection) => {
      if (next === section) return;
      if (section === "debug") {
         try { await debugRepository.flush(); } catch { return; }
      }
      useEditorStore.getState().set({ editing: next === "editor" });
      setSection(next);
   };
   const openSimulation = () => void changeSection("designer");
   const designerZoom = { pageZoom, onAutoZoom: () => setAutoZoom(true) };
   return (
      <main data-canvas-page data-canvas-section={section} className="canvas-page relative h-dvh w-full overflow-hidden bg-canvas" style={pageZoom > 1 ? { zoom: pageZoom, height: `${100 / pageZoom}dvh` } : undefined} aria-label={IS_PRODUCTION && isSimulation ? "Simulador de entorno" : undefined}>
         <PortfolioNavigation section={projectSection} project={project} onSimulation={openSimulation} />
         <div className="canvas-page-content">
            {!isSimulation && <PortfolioOverview key={destination} section={projectSection} project={project} params={params} onSimulation={openSimulation} />}
            {isSimulation && <div className="canvas-workspace">
               {section === "app" && <AppPreview />}
               <Suspense fallback={<p role="status">Cargando vista…</p>}><CanvasDebugSettingsProvider>
                  {IS_PRODUCTION ? <EnvironmentDesigner production {...designerZoom} /> : <PersistentCanvasProvider renderEnabled={section !== "app"}>
                     {section === "designer" && <EnvironmentDesigner {...designerZoom} />}
                     {section === "editor" && (editing ? (no3D ? <div className="canvas-ui-only">3D desactivado · Actívalo desde Escena para editar el terreno.</div> : <ScenarioEditor />) : <EnvironmentDesigner {...designerZoom} />)}
                     {section === "sandbox" && (no3D ? <div className="canvas-ui-only">3D desactivado · Actívalo desde Escena para probar objetos.</div> : <PersistentViewportContext.Provider value={null}><CanvasSandBox standalone /></PersistentViewportContext.Provider>)}
                     {section === "portraits" && <Suspense fallback={<p>Cargando editor de animaciones…</p>}><PortraitAnimationLab /></Suspense>}
                     {section === "debug" && <CanvasDebugMode source={scene} no3D={no3D} />}
                     {section === "lab" && (no3D ? <div className="canvas-ui-only">3D desactivado · Actívalo desde Escena para probar modelos.</div> : <PersistentViewportContext.Provider value={null}><ModelTestLab sectionNavigation={false} onSandbox={() => setSection("sandbox")} onEditor={() => setSection("editor")} /></PersistentViewportContext.Provider>)}
                  </PersistentCanvasProvider>}
               </CanvasDebugSettingsProvider></Suspense>
            </div>}
            {isSimulation && !IS_PRODUCTION && adminMode && <CanvasSectionMenu section={section === "editor" && !editing ? "designer" : section} onChange={changeSection} />}
         </div>
      </main>
   );
}
