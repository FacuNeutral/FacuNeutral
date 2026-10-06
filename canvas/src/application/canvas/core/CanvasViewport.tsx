//* @type Component
//* @context Canvas
//* @utility Viewport compartido: canvas de React Three Fiber con camara ortografica isometrica y controles de orbita.

import type { ReactNode } from "react";
import { Canvas as R3FCanvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";


export default function CanvasViewport({ children, controlsEnabled = true, onPointerMissed }: { children?: ReactNode; controlsEnabled?: boolean; onPointerMissed?: () => void }) {
   return (
      <div className="h-full w-full">
         <R3FCanvas onPointerMissed={onPointerMissed} orthographic shadows="percentage" dpr={[1, 2]} camera={{ position: [10, 10, 10], zoom: 80, near: 0.1, far: 200 }}>
            <OrbitControls makeDefault enabled={controlsEnabled} />
            {children}
         </R3FCanvas>
      </div>
   );
}
