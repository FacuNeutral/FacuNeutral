//* @type Component
//* @context Canvas
//* @utility FPS, device GPU utilization, page heap memory and zoom. Ctrl + Alt + R toggles visibility.

import { useEffect, useState, type RefObject } from "react";
import type { OrthographicCamera } from "three";
import type { ViewportSample } from "./ViewportMetrics";
import useHardwareTelemetry from "../development/debug/useHardwareTelemetry";
import { fpsSeverity, gpuSeverity, ramSeverity } from "../development/debug/metricSeverity";

interface FpsCounterProps {
   cameraRef: RefObject<OrthographicCamera | null>;
   initialZoom: number;
   metricsRef: RefObject<ViewportSample | null>;
   onVisibilityChange: (visible: boolean) => void;
}

const measured = (value: number | null | undefined, unit: string, decimals = 1) =>
   typeof value === "number" && Number.isFinite(value) && value >= 0 ? `${value.toFixed(decimals)} ${unit}` : "N/D";

export default function FpsCounter({ cameraRef, initialZoom, metricsRef, onVisibilityChange }: FpsCounterProps) {
   const [visible, setVisible] = useState(true);

   useEffect(() => { onVisibilityChange(visible); }, [visible, onVisibilityChange]);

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

   return visible ? <CounterReadings cameraRef={cameraRef} initialZoom={initialZoom} metricsRef={metricsRef} /> : null;
}

function CounterReadings({ cameraRef, initialZoom, metricsRef }: Omit<FpsCounterProps, "onVisibilityChange">) {
   const [metrics, setMetrics] = useState<ViewportSample | null>(null);
   const [zoom, setZoom] = useState(100);
   const hardware = useHardwareTelemetry();
   const colors = { normal: "#73dca8", warning: "#e5d174", high: "#f5a261", critical: "#fa6666", unknown: "#fff" };

   useEffect(() => {
      const timer = window.setInterval(() => {
         if (document.hidden) return;
         setMetrics(metricsRef.current);
         setZoom(Math.round(((cameraRef.current?.zoom ?? initialZoom) / initialZoom) * 100));
      }, 500);
      return () => window.clearInterval(timer);
   }, [cameraRef, initialZoom, metricsRef]);

   return (
      <div className="canvas-fps-counter pointer-events-none absolute left-2 top-2 z-10 whitespace-nowrap rounded bg-black/60 px-2 py-1 font-mono text-xs tabular-nums text-white">
         <div style={{ color: colors[fpsSeverity(metrics?.fps)] }}>{metrics ? Math.round(metrics.fps) : "N/D"} FPS</div>
         {hardware?.gpus.length ? hardware.gpus.map(gpu => <div key={gpu.index} title={`${gpu.name} · Incluye otras aplicaciones`} aria-label={`Gpu: ${gpu.name}`}>Gpu{hardware.gpus.length > 1 ? ` ${gpu.index}` : ""}: <span style={{ color: colors[gpuSeverity(gpu.utilizationPercent)] }}>{measured(gpu.utilizationPercent, "%", 0)}</span></div>) : <div>Gpu: N/D</div>}
         <div aria-label="Heap JavaScript aproximado de la página; incluye la interfaz, no incluye VRAM ni toda la RAM">Ram: <span style={{ color: colors[ramSeverity(metrics?.heapBytes)] }}>{measured(metrics?.heapBytes == null ? null : metrics.heapBytes / 1_000_000, "MB")}</span></div>
         <div className="tabular-nums" aria-label="Zoom actual de la cámara">Zoom: {zoom}%</div>
      </div>
   );
}
