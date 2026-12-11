//* @type Entrypoint
//* @context Global
//* @utility Mount startup controls while the application and asset cache initialize.

import { createRoot } from "react-dom/client";
import { lazy, Suspense, useState } from "react";
import { BrowserRouter, useLocation } from "react-router-dom";
import { initializeCanvasCache } from "./application/canvas/core/persistentSceneCache";
import { resolvePortfolioView } from "./application/canvas/data/portfolioProjects";
import QuickRenderControls, { QuickRenderControlsTarget } from "./application/canvas/ui/QuickRenderControls";
import "./styles/index.css";
import { loadAppearanceSettings } from "./application/canvas/state/appearanceSettings";
import { useAdminModeShortcut } from "./zustand/adminMode";

void initializeCanvasCache();
// eslint-disable-next-line react-refresh/only-export-components -- Entry point owns the lazy application mount.
const App = lazy(async () => { await loadAppearanceSettings(); return import("./App.tsx"); });

// eslint-disable-next-line react-refresh/only-export-components -- Startup controls must mount before App imports.
function CanvasApplication() {
   useAdminModeShortcut();
   const { pathname, search } = useLocation();
   const [target, setTarget] = useState<HTMLDivElement | null>(null);
   const { isSimulation, project } = resolvePortfolioView(new URLSearchParams(search));
   const showControls = pathname === "/" && isSimulation && !project?.sample &&
      import.meta.env.VITE_PRODUCTION?.toLowerCase() !== "true";
   return <QuickRenderControlsTarget.Provider value={setTarget}>
      <Suspense fallback={<main data-canvas-startup className="grid h-dvh place-items-center bg-canvas text-slate-300"><p role="status">Iniciando interfaz…</p></main>}><App /></Suspense>
      {showControls && <QuickRenderControls target={target} />}
   </QuickRenderControlsTarget.Provider>;
}

// Keep controls interactive while storage, application modules and scene settings load.
createRoot(document.getElementById("root")!).render(<BrowserRouter><CanvasApplication /></BrowserRouter>);
