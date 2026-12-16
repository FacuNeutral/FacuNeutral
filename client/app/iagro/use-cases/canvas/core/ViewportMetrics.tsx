import { useRef } from "react";
import { useFrame } from "@react-three/fiber";

export interface ViewportSample { fps: number; heapBytes: number | null }

/** Lightweight HUD readings; detailed render profiling belongs to the debug section. */
export default function ViewportMetrics({ onSample }: { onSample: (sample: ViewportSample) => void }) {
   const timing = useRef({ started: 0, frames: 0 });
   useFrame(() => {
      const now = performance.now();
      if (document.hidden || !timing.current.started) { timing.current = { started: now, frames: 0 }; return; }
      timing.current.frames++;
      const elapsed = now - timing.current.started;
      if (elapsed < 500) return;
      const memory = (performance as Performance & { memory?: { usedJSHeapSize?: number } }).memory;
      const bytes = memory?.usedJSHeapSize;
      onSample({ fps: timing.current.frames * 1000 / elapsed, heapBytes: typeof bytes === "number" && Number.isFinite(bytes) && bytes >= 0 ? bytes : null });
      timing.current = { started: now, frames: 0 };
   });
   return null;
}
