import type { DebugMetrics } from "./DebugMetrics";
import type { HardwareTelemetry } from "./hardwareTelemetry";

export type MetricPeaks = Record<string, number>;

/** Track only valid measurements. Unavailable readings never erase a previous maximum. */
export function recordMetricPeaks(previous: MetricPeaks, metrics?: DebugMetrics | null, hardware?: HardwareTelemetry | null): MetricPeaks {
   const next = { ...previous };
   const record = (key: string, value: unknown) => {
      if (typeof value === "number" && Number.isFinite(value) && value >= 0) next[key] = Math.max(next[key] ?? value, value);
   };
   if (metrics) for (const [key, value] of Object.entries(metrics)) {
      if (key !== "fps" && key !== "gpuTimingSupported" && key !== "heapLimitMiB" && (key !== "gpuMs" || metrics.gpuTimingSupported)) record(key, value);
   }
   if (hardware?.available) for (const gpu of hardware.gpus) {
      record(`gpu:${gpu.index}:utilizationPercent`, gpu.utilizationPercent);
      record(`gpu:${gpu.index}:temperatureC`, gpu.temperatureC);
      record(`gpu:${gpu.index}:memoryUsedMiB`, gpu.memoryUsedMiB);
   }
   return next;
}
