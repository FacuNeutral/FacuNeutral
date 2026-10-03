//* @type Page
//* @context Canvas
//* @utility Vista raiz. Monta el escenario 3D; con VITE_CANVAS_SANDBOX=true usa el escenario de pruebas.

import { Canvas, CanvasSandBox } from "@/application/canvas";

const IS_CANVAS_SANDBOX = import.meta.env.VITE_CANVAS_SANDBOX === "true";

export default function CanvasPage() {
   return (
      <main className="h-screen w-full overflow-hidden bg-canvas">
         {IS_CANVAS_SANDBOX ? <CanvasSandBox /> : <Canvas />}
      </main>
   );
}
