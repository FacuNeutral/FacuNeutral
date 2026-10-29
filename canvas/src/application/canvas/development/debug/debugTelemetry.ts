import type { DebugMetrics } from "./DebugMetrics";
import type { HardwareTelemetry } from "./hardwareTelemetry";
import type { MetricPeaks } from "./metricPeaks";
import type { DebugOptions } from "./debugOptions";
import type { Scenario } from "../../data/scenarioSchema";

export interface DebugSnapshot {
   sampledAt: number;
   debugStartedAt: number;
   debugElapsedMs: number;
   metrics: DebugMetrics;
   hardware: HardwareTelemetry | null;
   peaks: MetricPeaks;
   options: DebugOptions;
   scenario: Scenario;
}

declare global {
   interface Window { __canvasDebug?: DebugSnapshot }
}

/** Publish the same unrounded readings as the panel, only while debugging is mounted. */
export function publishDebugSnapshot(snapshot: DebugSnapshot) {
   window.__canvasDebug = snapshot;
   return () => {
      if (window.__canvasDebug === snapshot) delete window.__canvasDebug;
   };
}
