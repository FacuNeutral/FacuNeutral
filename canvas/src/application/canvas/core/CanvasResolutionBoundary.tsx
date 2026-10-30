import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { canvasResolution } from "./canvasResolution";
import "./canvas-resolution.css";

function ResolutionAlert() {
   const dialog = useRef<HTMLDialogElement>(null);
   useEffect(() => {
      const element = dialog.current!;
      element.showModal();
      return () => element.close();
   }, []);
   return createPortal(<dialog ref={dialog} className="canvas-resolution-alert" role="alertdialog" aria-modal="true" aria-labelledby="canvas-resolution-title" aria-describedby="canvas-resolution-description" onCancel={event => event.preventDefault()}>
      <h2 id="canvas-resolution-title">Haciendo zoom automático…</h2>
      <p id="canvas-resolution-description">Ajustando el canvas al máximo de 1920 px de ancho.</p>
   </dialog>, document.fullscreenElement ?? document.body);
}

export default function CanvasResolutionBoundary({ requestedDpr, children }: { requestedDpr?: number; children: (dpr: number) => ReactNode }) {
   const host = useRef<HTMLDivElement>(null);
   const [measurement, setMeasurement] = useState({ width: 0, deviceDpr: 1, revision: 0 });
   const [dismissedAlert, setDismissedAlert] = useState("");
   useLayoutEffect(() => {
      const measure = () => setMeasurement(previous => {
         const width = host.current!.clientWidth, deviceDpr = window.devicePixelRatio || 1;
         return previous.width === width && previous.deviceDpr === deviceDpr ? previous : { width, deviceDpr, revision: previous.revision + 1 };
      });
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(host.current!);
      window.addEventListener("resize", measure);
      window.visualViewport?.addEventListener("resize", measure);
      return () => {
         observer.disconnect();
         window.removeEventListener("resize", measure);
         window.visualViewport?.removeEventListener("resize", measure);
      };
   }, []);
   const targetDpr = requestedDpr ?? Math.min(measurement.deviceDpr, 2);
   const resolution = canvasResolution(measurement.width, targetDpr);
   const alertKey = `${measurement.revision}:${targetDpr}`;
   useEffect(() => {
      if (!resolution.adjusting) return;
      // Keep the notice readable while the renderer resizes its drawing buffer.
      const timer = window.setTimeout(() => setDismissedAlert(alertKey), 750);
      return () => window.clearTimeout(timer);
   }, [resolution.adjusting, alertKey]);
   return <div ref={host} className="canvas-resolution-host">
      <div className="canvas-resolution-container">
         {measurement.width > 0 && children(resolution.dpr)}
      </div>
      {resolution.adjusting && dismissedAlert !== alertKey && <ResolutionAlert />}
   </div>;
}
