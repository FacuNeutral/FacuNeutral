import { describe, expect, it } from "vitest";
import { parseNvidiaTelemetry, parseNvidiaThermalLimits } from "./hardwareTelemetry";

describe("native GPU telemetry", () => {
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
