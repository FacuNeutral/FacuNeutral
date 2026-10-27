//* @type Component
//* @context Canvas
//* @utility Live FPS and camera zoom in the canvas corner. Ctrl + Alt + R toggles visibility.

import { useEffect, useState, type RefObject } from "react";
import type { OrthographicCamera } from "three";

export default function FpsCounter({ cameraRef, initialZoom }: { cameraRef: RefObject<OrthographicCamera | null>; initialZoom: number }) {
   const [visible, setVisible] = useState(true);
   const [fps, setFps] = useState(0);
   const [zoom, setZoom] = useState(100);

   useEffect(() => {
      const onKeyDown = (event: KeyboardEvent) => {
         if (event.ctrlKey && event.altKey && event.code === "KeyR") {
            event.preventDefault();
            setVisible((v) => !v);
         }
      };
      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
   }, []);

   useEffect(() => {
      if (!visible) return;
      let frames = 0;
      let last = performance.now();
      let raf = requestAnimationFrame(function tick(now) {
         frames++;
         if (now - last >= 500) {
            setFps(Math.round((frames * 1000) / (now - last)));
            setZoom(Math.round(((cameraRef.current?.zoom ?? initialZoom) / initialZoom) * 100));
            frames = 0;
            last = now;
         }
         raf = requestAnimationFrame(tick);
      });
      return () => cancelAnimationFrame(raf);
   }, [visible, cameraRef, initialZoom]);

   if (!visible) return null;
   return (
      <div className="canvas-fps-counter pointer-events-none absolute left-2 top-2 z-10 rounded bg-black/60 px-2 py-1 font-mono text-xs text-white">
         <div>{fps} FPS</div>
         <div className="tabular-nums" aria-label="Zoom actual de la cámara">Zoom: {zoom}%</div>
      </div>
   );
}
