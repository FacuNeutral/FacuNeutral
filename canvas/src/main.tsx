//* @type Entrypoint
//* @context Global
//* @utility Punto de montaje de React. Solo renderiza <App /> e importa estilos globales.

import { createRoot } from "react-dom/client";
import { initializeCanvasCache } from "./application/canvas/core/persistentSceneCache";
import "./styles/index.css";

// Delay eager GLB/texture imports until the asset cache controls this page.
const cacheReady = Promise.race([initializeCanvasCache(), new Promise<void>(resolve => setTimeout(resolve, 4000))]);
void cacheReady.then(() => import("./App.tsx")).then(({ default: App }) => {
   createRoot(document.getElementById("root")!).render(<App />);
});
