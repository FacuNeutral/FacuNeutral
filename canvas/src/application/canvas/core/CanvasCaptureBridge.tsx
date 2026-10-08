//* @type Component
//* @context Canvas
//* @utility Registers the canvas renderer and handles Ctrl+Alt+C anywhere: copies a snapshot of the 3D canvas (no UI) to the clipboard and shows a small notice.

import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import { copyCanvasSnapshot, registerCanvas } from "./canvasCapture";

export default function CanvasCaptureBridge() {
   const gl = useThree((state) => state.gl);

   useEffect(() => {
      registerCanvas(gl.domElement);
      const onKey = (event: KeyboardEvent) => {
         if (!(event.ctrlKey && event.altKey && event.code === "KeyC")) return;
         event.preventDefault();
         event.stopImmediatePropagation();
         copyCanvasSnapshot(gl.domElement);
      };
      window.addEventListener("keydown", onKey, true);
      return () => { window.removeEventListener("keydown", onKey, true); registerCanvas(null); };
   }, [gl]);

   return null;
}
