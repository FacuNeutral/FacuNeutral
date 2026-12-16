import { describe, expect, it } from "vitest";
import { parseNvidiaTelemetry, parseNvidiaThermalLimits } from "./hardwareTelemetry";

describe("native GPU telemetry", () => {
   it("captures power states and clocks so utilization changes can be interpreted", () => {
      expect(parseNvidiaTelemetry("0, NVIDIA GTX 970, 38, 55, 3000, 4096, P5, 734, 810, 31.62")[0]).toMatchObject({
         performanceState: "P5", graphicsClockMHz: 734, memoryClockMHz: 810, powerWatts: 31.62,
      });
      expect(parseNvidiaTelemetry("0, NVIDIA GTX 970, 18, 58, 3000, 4096, N/A, N/A, N/A, N/A")[0]).toMatchObject({
         utilizationPercent: 18, performanceState: null, graphicsClockMHz: null, memoryClockMHz: null, powerWatts: null,
      });
   });
   it("reads per-device throttling limits and leaves unsupported limits unknown", () => {
      const report = "Header\nGPU 00000000:09:00.0\n    Temperature\n        GPU Slowdown Temp : 91 C\nGPU 00000000:10:00.0\n    Temperature\n        GPU Slowdown Temp : N/A\n";
      expect(parseNvidiaThermalLimits(report)).toEqual([91, null]);
      expect(parseNvidiaThermalLimits("driver unavailable")).toEqual([]);
   });
   it("parses multiple devices and preserves real zero readings", () => {
      const gpus = parseNvidiaTelemetry("0, NVIDIA GeForce GTX 970, 0, 72, 3057, 4096\r\n1, NVIDIA RTX, 80, 65, 8000, 16384\n");
      expect(gpus).toHaveLength(2);
      expect(gpus[0]).toEqual({ index: 0, name: "NVIDIA GeForce GTX 970", utilizationPercent: 0, temperatureC: 72, memoryUsedMiB: 3057, memoryTotalMiB: 4096 });
   });
   it("keeps unsupported and invalid measurements unavailable instead of inventing zeros", () => {
      expect(parseNvidiaTelemetry("0, NVIDIA, [N/A], N/A, N/A, 4096")[0]).toMatchObject({ utilizationPercent: null, temperatureC: null, memoryUsedMiB: null });
      expect(parseNvidiaTelemetry("0, NVIDIA, 120, -3, not-a-number, 4096")[0]).toMatchObject({ utilizationPercent: null, temperatureC: null, memoryUsedMiB: null });
      expect(parseNvidiaTelemetry("driver not available")).toEqual([]);
   });
});
