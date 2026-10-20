import { test } from "vitest";
import assert from "node:assert/strict";
import { summarize, compareReports } from "./canvas-performance-report.mjs";

test("unavailable sensors do not become zero and cached hardware is counted once", () => {
   const hardware = { available: true, sampledAt: "one", gpus: [{ index: 0, name: "GPU", utilizationPercent: 50, temperatureC: null }] };
   const summary = summarize([
      { metrics: { fps: 20, cpuMs: 0, gpuMs: 99, gpuTimingSupported: false, heapMiB: null }, hardware },
      { metrics: { fps: 60, cpuMs: 4, gpuMs: 2, gpuTimingSupported: true, heapMiB: NaN }, hardware },
   ]);
   assert.equal(summary.fps.mean, 40);
   assert.equal(summary.cpuMs.min, 0);
   assert.equal(summary.gpuMs.mean, 2);
   assert.equal(summary["gpu:0:utilizationPercent"].count, 1);
   assert.equal(summary["gpu:0:temperatureC"], undefined);
   assert.equal(summary.heapMiB, undefined);
});

test("comparison flags different workloads and handles a zero baseline", () => {
   const baseline = { scenario: { id: "a" }, options: { dpr: 1 }, environment: { renderer: "GPU" }, durationMs: 30000, warmupMs: 10000,
      summary: { fps: { mean: 40 }, calls: { mean: 0 } } };
   const current = { ...baseline, options: { dpr: 2 }, summary: { fps: { mean: 60 }, calls: { mean: 2 } } };
   const comparison = compareReports(baseline, current);
   assert.equal(comparison.comparable, false);
   assert.deepEqual(comparison.mismatches, ["options"]);
   assert.equal(comparison.means.fps.percent, 50);
   assert.equal(comparison.means.calls.percent, null);
   assert.equal(compareReports(baseline, baseline).comparable, true);
   const transition = { ...baseline, workload: { from: "clear", to: "rainy" } };
   assert.deepEqual(compareReports(baseline, transition).mismatches, ["workload"]);
   assert.equal(compareReports(transition, { ...transition }).comparable, true);
   assert.deepEqual(compareReports(transition, { ...transition, workload: { from: "clear", to: "hail" } }).mismatches, ["workload"]);
});
