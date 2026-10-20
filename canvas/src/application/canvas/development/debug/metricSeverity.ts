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
   return fps < 30 ? "critical" : fps < 45 ? "high" : fps < 55 ? "warning" : "normal";
}
