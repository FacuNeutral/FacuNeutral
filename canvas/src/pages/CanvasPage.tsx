//* @type Page
//* @context Canvas
//* @utility Vista raiz. Monta el escenario 3D; con VITE_CANVAS_SANDBOX=true usa el escenario de pruebas.

import { Canvas, CanvasSandBox } from "@/application/canvas";
import CanvasDebugSettingsProvider from "@/application/canvas/development/debug/CanvasDebugSettingsProvider";

const IS_CANVAS_SANDBOX = import.meta.env.VITE_CANVAS_SANDBOX === "true";

export default function CanvasPage() {
   return (
      <main className="h-screen w-full overflow-hidden bg-canvas">
         <CanvasDebugSettingsProvider>{IS_CANVAS_SANDBOX ? <CanvasSandBox /> : <Canvas />}</CanvasDebugSettingsProvider>
      </main>
   );
}
