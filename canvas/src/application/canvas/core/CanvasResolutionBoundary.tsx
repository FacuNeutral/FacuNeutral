import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { canvasResolution, MAX_CANVAS_WIDTH } from "./canvasResolution";
import "./canvas-resolution.css";

export default function CanvasResolutionBoundary({ requestedDpr, children }: { requestedDpr?: number; children: (dpr: number) => ReactNode }) {
   const host = useRef<HTMLDivElement>(null);
   const [measurement, setMeasurement] = useState({ width: 0, deviceDpr: 1 });
   useLayoutEffect(() => {
      const measure = () => setMeasurement(previous => {
         const width = host.current!.clientWidth, deviceDpr = window.devicePixelRatio || 1;
         return previous.width === width && previous.deviceDpr === deviceDpr ? previous : { width, deviceDpr };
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
   return <div ref={host} className="canvas-resolution-host">
      <div className="canvas-resolution-container" style={{ maxWidth: MAX_CANVAS_WIDTH }}>
         {measurement.width > 0 && children(resolution.dpr)}
      </div>
   </div>;
}
