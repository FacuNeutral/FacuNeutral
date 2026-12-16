import { describe, expect, it } from "vitest";
import { recordMetricPeaks } from "./metricPeaks";
import type { DebugMetrics } from "./DebugMetrics";
import type { HardwareTelemetry } from "./hardwareTelemetry";

const metric = (patch: Partial<DebugMetrics> = {}): DebugMetrics => ({
   fps: 60, p95: 17, stalls: 0, sceneTriangles: 100, triangles: 200, calls: 10, textures: 4, geometries: 5, dpr: 1,
   cpuMs: 2, gpuMs: 3, gpuTimingSupported: true, heapMiB: 100, heapLimitMiB: 1000, sceneBuffersMiB: 2, ...patch,
});
const hardware = (temperature: number, index = 0): HardwareTelemetry => ({
   available: true, sampledAt: "2026-10-19T00:00:00Z", gpus: [{ index, name: "GPU", temperatureC: temperature, utilizationPercent: 50, memoryUsedMiB: 1000, memoryTotalMiB: 4096 }],
});

describe("debugging measurement maxima", () => {
   it("retains highs across falling values and excludes FPS and capability flags", () => {
      const first = recordMetricPeaks({}, metric({ cpuMs: 10, heapMiB: 200 }));
      const second = recordMetricPeaks(first, metric({ cpuMs: 2, heapMiB: 100, triangles: 500 }));
      expect(second.cpuMs).toBe(10); expect(second.heapMiB).toBe(200); expect(second.triangles).toBe(500);
      expect(second).not.toHaveProperty("fps"); expect(second).not.toHaveProperty("gpuTimingSupported");
      expect(first.triangles).toBe(200);
   });
   it("ignores absent, nonfinite and unsupported GPU readings while retaining genuine zeros", () => {
      const peaks = recordMetricPeaks({}, metric({ cpuMs: null, gpuMs: 99, gpuTimingSupported: false, heapMiB: NaN, sceneBuffersMiB: Infinity }));
      expect(peaks).not.toHaveProperty("cpuMs"); expect(peaks).not.toHaveProperty("gpuMs");
      expect(peaks).not.toHaveProperty("heapMiB"); expect(peaks).not.toHaveProperty("sceneBuffersMiB");
      expect(peaks.stalls).toBe(0);
   });
   it("tracks hardware independently per device and resets to the current readings", () => {
      const peaks = recordMetricPeaks(recordMetricPeaks({}, metric({ cpuMs: 20 }), hardware(80)), null, hardware(70, 1));
      const lower = recordMetricPeaks(peaks, metric({ cpuMs: 2 }), hardware(40));
      expect(lower["gpu:0:temperatureC"]).toBe(80); expect(lower["gpu:1:temperatureC"]).toBe(70);
      const reset = recordMetricPeaks({}, metric({ cpuMs: 2 }), hardware(40));
      expect(reset.cpuMs).toBe(2); expect(reset["gpu:0:temperatureC"]).toBe(40);
      expect(reset).not.toHaveProperty("gpu:1:temperatureC");
   });
});
