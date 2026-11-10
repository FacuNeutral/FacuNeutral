//* @type Entrypoint
//* @context Global
//* @utility Mount startup controls while the application and asset cache initialize.

import { createRoot } from "react-dom/client";
import { lazy, Suspense } from "react";
import { BrowserRouter, useLocation } from "react-router-dom";
import { initializeCanvasCache } from "./application/canvas/core/persistentSceneCache";
import QuickRenderControls from "./application/canvas/ui/QuickRenderControls";
import "./styles/index.css";
import { loadAppearanceSettings } from "./application/canvas/state/appearanceSettings";

void initializeCanvasCache();
// eslint-disable-next-line react-refresh/only-export-components -- Entry point owns the lazy application mount.
const App = lazy(async () => { await loadAppearanceSettings(); return import("./App.tsx"); });

// eslint-disable-next-line react-refresh/only-export-components -- Startup controls must mount before App imports.
function DevelopmentControls() {
   const { pathname } = useLocation();
   return pathname === "/" && import.meta.env.VITE_PRODUCTION?.toLowerCase() !== "true" ? <QuickRenderControls /> : null;
}

// Keep controls interactive while storage, application modules and scene settings load.
createRoot(document.getElementById("root")!).render(<BrowserRouter>
   <Suspense fallback={<main data-canvas-startup className="grid h-dvh place-items-center bg-canvas text-slate-300"><p role="status">Iniciando interfaz…</p></main>}><App /></Suspense>
   <DevelopmentControls />
</BrowserRouter>);
