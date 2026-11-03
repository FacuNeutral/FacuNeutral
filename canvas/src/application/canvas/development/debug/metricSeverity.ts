export type MetricSeverity = "normal" | "warning" | "high" | "critical" | "unknown";
export const FRAME_BUDGET_MS = 1000 / 60;

/** Capacity ratios are independent of session peaks, which are observations rather than limits. */
export function capacitySeverity(value: number | null | undefined, capacity: number | null | undefined): MetricSeverity {
   if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || typeof capacity !== "number" || !Number.isFinite(capacity) || capacity <= 0) return "unknown";
   const ratio = value / capacity;
   return ratio >= 0.85 ? "critical" : ratio >= 0.70 ? "high" : ratio > 0.50 ? "warning" : "normal";
}

export function fpsSeverity(fps: number | null | undefined): MetricSeverity {
   if (typeof fps !== "number" || !Number.isFinite(fps) || fps < 0) return "unknown";
   return fps <= 25 ? "critical" : fps <= 40 ? "warning" : "normal";
}

/** Page heap thresholds use decimal MB, matching the normal viewport HUD. */
export function ramSeverity(bytes: number | null | undefined): MetricSeverity {
   if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes < 0) return "unknown";
   return bytes >= 500_000_000 ? "critical" : bytes >= 350_000_000 ? "warning" : "normal";
}

/** Normal HUD GPU utilization uses three bands without an orange intermediate state. */
export function gpuSeverity(percent: number | null | undefined): MetricSeverity {
   if (typeof percent !== "number" || !Number.isFinite(percent) || percent < 0) return "unknown";
   return percent >= 80 ? "critical" : percent > 60 ? "warning" : "normal";
}
