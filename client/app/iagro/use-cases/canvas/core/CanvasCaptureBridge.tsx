//* @type Component
//* @context Canvas
//* @utility Registers the canvas renderer and handles Ctrl+Alt+C anywhere: copies a snapshot of the 3D canvas (no UI) to the clipboard and shows a small notice.

import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import { useGlobalShortcut } from "@/main/components/keyboard-shortcuts/useGlobalShortcut";
import { canvasCaptureShortcut } from "@/main/components/keyboard-shortcuts/portfolioShortcuts";
import { copyCanvasSnapshot, registerCanvas } from "./canvasCapture";

export default function CanvasCaptureBridge() {
   const gl = useThree((state) => state.gl);

   useEffect(() => {
      registerCanvas(gl.domElement);
      return () => registerCanvas(null);
   }, [gl]);
   useGlobalShortcut(canvasCaptureShortcut, () => copyCanvasSnapshot(gl.domElement));

   return null;
}
