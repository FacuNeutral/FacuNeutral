import { useEffect, useRef, useState } from "react";
import type { HardwareTelemetry } from "./hardwareTelemetry";

export default function useHardwareTelemetry(onSample?: (sample: HardwareTelemetry) => void) {
   const [telemetry, setTelemetry] = useState<HardwareTelemetry | null>(null);
   const sample = useRef(onSample);
   sample.current = onSample;
   useEffect(() => {
      let stopped = false;
      let timeout: ReturnType<typeof setTimeout>;
      let active: AbortController | null = null;
      const poll = async () => {
         if (document.hidden) { if (!stopped) timeout = setTimeout(poll, 3000); return; }
         active = new AbortController();
         try {
            const response = await fetch("/api/canvas-debug/hardware", { cache: "no-store", signal: active.signal });
            if (!response.ok) throw new Error("Hardware telemetry unavailable");
            const value: HardwareTelemetry = await response.json();
            if (!stopped) {
               setTelemetry(Array.isArray(value.gpus) ? value : null);
               if (Array.isArray(value.gpus)) sample.current?.(value);
            }
         } catch { if (!stopped) setTelemetry(null); }
         finally { if (!stopped) timeout = setTimeout(poll, 3000); }
      };
      void poll();
      return () => { stopped = true; clearTimeout(timeout); active?.abort(); };
   }, []);
   return telemetry;
}
