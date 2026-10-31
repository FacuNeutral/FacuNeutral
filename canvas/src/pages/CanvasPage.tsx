//* @type Page
//* @context Canvas
//* @utility Root canvas sections; VITE_PRODUCTION opens the presentation-only environment simulator.

import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Canvas, CanvasSandBox } from "@/application/canvas";
import CanvasDebugSettingsProvider from "@/application/canvas/development/debug/CanvasDebugSettingsProvider";
import CanvasDebugMode from "@/application/canvas/development/debug/CanvasDebugMode";
import ModelTestLab from "@/application/canvas/development/ModelTestLab";
import EnvironmentDesigner from "@/application/canvas/ui/EnvironmentDesigner";
import CanvasSectionMenu, { type CanvasSection } from "@/application/canvas/ui/CanvasSectionMenu";
import ScenarioEditor from "@/application/canvas/ui/ScenarioEditor";
import { useEditorStore } from "@/zustand/editor/editor.store";
import PersistentCanvasProvider from "@/application/canvas/core/PersistentCanvasProvider";
import { PersistentViewportContext } from "@/application/canvas/core/persistentViewportContext";

const IS_PRODUCTION = import.meta.env.VITE_PRODUCTION?.toLowerCase() === "true";
const PortraitAnimationLab = lazy(() => import("@/application/canvas/development/PortraitAnimationLab"));

export default function CanvasPage() {
   const [section, setSection] = useState<CanvasSection>(() => {
      if (IS_PRODUCTION) return "designer";
      if (new URLSearchParams(window.location.search).has("portraitLab")) return "portraits";
      if (new URLSearchParams(window.location.search).has("labModel")) return "lab";
      try {
         const saved = localStorage.getItem("poultry-track:canvas-section");
         if (saved === "editor" || saved === "sandbox" || saved === "lab" || saved === "debug" || saved === "portraits") return saved;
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
      <main className="relative h-dvh w-full overflow-hidden bg-canvas" aria-label={IS_PRODUCTION ? "Simulador de entorno" : undefined}>
         <CanvasDebugSettingsProvider>
            {IS_PRODUCTION ? <Canvas presentation /> : <PersistentCanvasProvider>
               {section === "designer" && <EnvironmentDesigner>{sectionMenu}</EnvironmentDesigner>}
               {section === "editor" && (editing ? <ScenarioEditor /> : <EnvironmentDesigner>{sectionMenu}</EnvironmentDesigner>)}
               {section === "sandbox" && <PersistentViewportContext.Provider value={null}><CanvasSandBox standalone /></PersistentViewportContext.Provider>}
               {section === "portraits" && <Suspense fallback={<p>Cargando editor de animaciones…</p>}><PortraitAnimationLab /></Suspense>}
               {section === "debug" && <CanvasDebugMode source={scene} onExit={() => setSection(previousSection.current)} />}
               {section === "lab" && <PersistentViewportContext.Provider value={null}><ModelTestLab sectionNavigation={false} onSandbox={() => setSection("sandbox")} onEditor={() => setSection("editor")} /></PersistentViewportContext.Provider>}
               {(section === "sandbox" || section === "lab" || section === "portraits" || (section === "editor" && editing)) && sectionMenu}
            </PersistentCanvasProvider>}
         </CanvasDebugSettingsProvider>
      </main>
   );
}
