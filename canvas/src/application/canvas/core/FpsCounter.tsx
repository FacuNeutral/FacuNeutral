//* @type Component
//* @context Canvas
//* @utility Contador de FPS en la esquina del canvas. Ctrl + Alt + R lo muestra u oculta.

import { useEffect, useState } from "react";

export default function FpsCounter() {
   const [visible, setVisible] = useState(true);
   const [fps, setFps] = useState(0);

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
            frames = 0;
            last = now;
         }
         raf = requestAnimationFrame(tick);
      });
      return () => cancelAnimationFrame(raf);
   }, [visible]);

   if (!visible) return null;
   return (
      <div className="pointer-events-none absolute right-2 top-2 z-10 rounded bg-black/60 px-2 py-1 font-mono text-xs text-white">
         {fps} FPS
      </div>
   );
}
