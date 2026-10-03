//* @type Component
//* @context Canvas
//* @utility Escenario de pruebas (testing). Luces basicas y un cubo para verificar la integracion de Three.js.

import CanvasViewport from "../core/CanvasViewport";
import TestCube from "./TestCube";

export default function CanvasSandBox() {
   return (
      <CanvasViewport>
         <ambientLight intensity={0.6} />
         <directionalLight position={[5, 8, 4]} intensity={1.6} />
         <TestCube />
      </CanvasViewport>
   );
}
