//* @type Page
//* @context Canvas
//* @utility Root canvas sections; VITE_PRODUCTION opens the presentation-only environment simulator.

import { lazy, Suspense, useEffect, useRef, useState } from "react";
import CanvasDebugSettingsProvider from "@/application/canvas/development/debug/CanvasDebugSettingsProvider";
import EnvironmentDesigner from "@/application/canvas/ui/EnvironmentDesigner";
import AppPreview from "@/application/canvas/ui/AppPreview";
import CanvasSectionMenu, { type CanvasSection } from "@/application/canvas/ui/CanvasSectionMenu";
import { useEditorStore } from "@/zustand/editor/editor.store";
import PersistentCanvasProvider from "@/application/canvas/core/PersistentCanvasProvider";
import { PersistentViewportContext } from "@/application/canvas/core/persistentViewportContext";
import { useQuickRenderSettings } from "@/application/canvas/state/quickRenderSettings";

const CanvasSandBox = lazy(() => import("@/application/canvas/development/CanvasSandBox"));
const CanvasDebugMode = lazy(() => import("@/application/canvas/development/debug/CanvasDebugMode"));
const ModelTestLab = lazy(() => import("@/application/canvas/development/ModelTestLab"));
const ScenarioEditor = lazy(() => import("@/application/canvas/ui/ScenarioEditor"));

const IS_PRODUCTION = import.meta.env.VITE_PRODUCTION?.toLowerCase() === "true";
const PortraitAnimationLab = lazy(() => import("@/application/canvas/development/PortraitAnimationLab"));

export default function CanvasPage() {
   const no3D = useQuickRenderSettings(state => state.sceneMode === "off");
   const [section, setSection] = useState<CanvasSection>(() => {
      if (IS_PRODUCTION) return "designer";
      if (new URLSearchParams(window.location.search).has("portraitLab")) return "portraits";
      if (new URLSearchParams(window.location.search).has("labModel")) return "lab";
      const requested = new URLSearchParams(window.location.search).get("canvasSection");
      if (["designer", "editor", "sandbox", "lab", "debug", "portraits", "app"].includes(requested)) return requested as CanvasSection;
      try {
         const saved = localStorage.getItem("poultry-track:canvas-section");
         if (saved === "editor" || saved === "sandbox" || saved === "lab" || saved === "debug" || saved === "portraits" || saved === "app") return saved;
      } catch { /* Storage may be unavailable. */ }
      return "designer";
   });
   const previousSection = useRef<CanvasSection>("designer");
   const scene = useEditorStore(s => s.db.scenarios.find(entry => entry.id === "main-3")!);
   const editing = useEditorStore(s => s.editing);
   useEffect(() => { if (!IS_PRODUCTION) void useEditorStore.getState().load(); }, []);
   useEffect(() => {
      if (IS_PRODUCTION) return;
      useEditorStore.getState().set({ editing: section === "editor" });
      try { localStorage.setItem("poultry-track:canvas-section", section); } catch { /* Storage may be unavailable. */ }
   }, [section]);
   const sectionMenu = <CanvasSectionMenu section={section === "editor" && !editing ? "designer" : section} onChange={next => { if (next === "debug") previousSection.current = section; useEditorStore.getState().set({ editing: next === "editor" }); setSection(next); }} />;
   return (
      <main data-canvas-page data-canvas-section={section} className="relative h-dvh w-full overflow-hidden bg-canvas" aria-label={IS_PRODUCTION ? "Simulador de entorno" : undefined}>
         {section === "app" && <AppPreview>{sectionMenu}</AppPreview>}
         <Suspense fallback={<p role="status">Cargando vista…</p>}><CanvasDebugSettingsProvider>
            {IS_PRODUCTION ? <EnvironmentDesigner production /> : <PersistentCanvasProvider renderEnabled={section !== "app"}>
               {section === "designer" && <EnvironmentDesigner>{sectionMenu}</EnvironmentDesigner>}
               {section === "editor" && (editing ? (no3D ? <div className="canvas-ui-only">3D desactivado · Actívalo desde Escena para editar el terreno.</div> : <ScenarioEditor />) : <EnvironmentDesigner>{sectionMenu}</EnvironmentDesigner>)}
               {section === "sandbox" && (no3D ? <div className="canvas-ui-only">3D desactivado · Actívalo desde Escena para probar objetos.</div> : <PersistentViewportContext.Provider value={null}><CanvasSandBox standalone /></PersistentViewportContext.Provider>)}
               {section === "portraits" && <Suspense fallback={<p>Cargando editor de animaciones…</p>}><PortraitAnimationLab /></Suspense>}
               {section === "debug" && (no3D ? <div className="canvas-ui-only">3D desactivado · Actívalo desde Escena para medir el renderizado.</div> : <CanvasDebugMode source={scene} onExit={() => setSection(previousSection.current)} />)}
               {section === "lab" && (no3D ? <div className="canvas-ui-only">3D desactivado · Actívalo desde Escena para probar modelos.</div> : <PersistentViewportContext.Provider value={null}><ModelTestLab sectionNavigation={false} onSandbox={() => setSection("sandbox")} onEditor={() => setSection("editor")} /></PersistentViewportContext.Provider>)}
               {(section === "sandbox" || section === "lab" || section === "portraits" || (section === "debug" && no3D) || (section === "editor" && editing)) && sectionMenu}
            </PersistentCanvasProvider>}
         </CanvasDebugSettingsProvider></Suspense>
      </main>
   );
}
