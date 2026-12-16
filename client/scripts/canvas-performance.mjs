// Run from portfolio/: npm run test:performance -- --out .canvas-test/performance/before.json
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { parseArgs } from "node:util";
import { summarize, compareReports } from "./canvas-performance-report.mjs";

const { values } = parseArgs({ options: {
   url: { type: "string", default: "http://localhost:8080" },
   duration: { type: "string", default: "30" }, warmup: { type: "string", default: "10" },
   out: { type: "string", default: ".canvas-test/performance/latest.json" },
   baseline: { type: "string" }, headless: { type: "boolean", default: false },
   weather: { type: "string" },
   help: { type: "boolean", default: false },
} });
if (values.help) {
   console.log("Usage: npm run test:performance -- [--url http://localhost:8080] [--warmup 10] [--duration 30] [--out file.json] [--baseline before.json] [--headless] [--weather overcast|drizzle|rainy|hail|hailstorm]");
   process.exit(0);
}
const durationMs = Number(values.duration) * 1000, warmupMs = Number(values.warmup) * 1000;
if (!Number.isFinite(durationMs) || durationMs < 1000 || durationMs > 600_000 || !Number.isFinite(warmupMs) || warmupMs < 0 || warmupMs > 600_000) {
   throw new Error("Duration must be 1..600 seconds and warmup 0..600 seconds.");
}
const baseline = values.baseline ? JSON.parse(await readFile(values.baseline, "utf8")) : null;
if (values.weather && !["overcast", "drizzle", "rainy", "hail", "hailstorm"].includes(values.weather)) throw new Error("Unknown transition weather.");
const { chromium } = await import("@playwright/test");
// Do not force SwiftShader: software rendering cannot measure hardware optimizations.
const browser = await chromium.launch({ headless: values.headless });
try {
   const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
   // Exercise the real controls with an isolated configuration; never save benchmark weather to disk.
   if (values.weather) {
      const response = await page.request.get(new URL("/api/canvas-debug", values.url).href);
      if (!response.ok()) throw new Error("Cannot load benchmark debug configuration.");
      const settings = await response.json();
      settings.current.weather = "clear";
      // Intercept fetch itself, including unload keepalive writes after page routes close.
      await page.addInitScript(settings => {
         const fetch = window.fetch.bind(window);
         window.fetch = async (input, init) => {
            const url = new URL(input instanceof Request ? input.url : input, location.href);
            if (url.pathname !== "/api/canvas-debug") return fetch(input, init);
            if ((init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase() !== "GET") {
               const command = JSON.parse(init?.body ?? await input.clone().text());
               if (command.action !== "current") throw new Error("Unexpected benchmark settings command.");
               settings.current = command.options;
            }
            return new Response(JSON.stringify(settings), { headers: { "Content-Type": "application/json" } });
         };
      }, settings);
   }
   const errors = [];
   page.on("pageerror", error => errors.push(error.message));
   await page.addInitScript(() => localStorage.setItem("poultry-track:canvas-section", "designer"));
   const benchmarkUrl = new URL(values.url);
   benchmarkUrl.searchParams.set("renderMode", "full");
   benchmarkUrl.searchParams.set("effectsMode", "full");
   benchmarkUrl.searchParams.set("canvasSection", "designer");
   // The application polls live sensors; scene readiness is checked explicitly below.
   await page.goto(benchmarkUrl.href, { waitUntil: "domcontentloaded", timeout: 120_000 });
   await page.getByRole("button", { name: "Debugging", exact: true }).click({ timeout: 120_000 });
   await page.waitForFunction(() => window.__canvasDebug?.metrics, undefined, { timeout: 120_000 });
   // Metrics start before progressive construction finishes. Measure the resident
   // scene rather than a changing mix of terrain, objects and loading effects.
   await page.waitForFunction(() => performance.getEntriesByName("canvas-loading-complete").length > 0, undefined, { timeout: 180_000 });
   console.log(`Warming up for ${warmupMs / 1000}s; measuring for ${durationMs / 1000}s...`);
   await page.waitForTimeout(warmupMs);
   const initialHandle = await page.evaluateHandle(() => window.__canvasDebug);
   const initial = await initialHandle.jsonValue();
   const workload = values.weather ? { from: "clear", to: values.weather } : null;
   const expected = { scenario: initial.scenario, options: { ...initial.options, ...(values.weather ? { weather: values.weather } : {}) } };
   const expectedHandle = await page.evaluateHandle(value => value, expected);
   const environment = await page.evaluate(() => {
      const canvas = document.querySelector("canvas"), gl = canvas?.getContext("webgl2");
      const extension = gl?.getExtension("WEBGL_debug_renderer_info");
      return { userAgent: navigator.userAgent, viewport: { width: innerWidth, height: innerHeight },
         deviceScaleFactor: devicePixelRatio,
         drawingBuffer: gl ? [gl.drawingBufferWidth, gl.drawingBufferHeight] : null,
         renderer: extension ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL) : gl?.getParameter(gl.RENDERER) ?? null,
         vendor: extension ? gl.getParameter(extension.UNMASKED_VENDOR_WEBGL) : null };
   });
   const samples = [], hardwareSamples = [];
   let last = initial.sampledAt, lastHardware = initial.hardware?.sampledAt;
   const startedAt = new Date().toISOString(), started = Date.now();
   if (values.weather) await page.locator(".canvas-debug-menu label").filter({ hasText: "Clima del cielo" }).locator("select").selectOption(values.weather);
   while (Date.now() - started < durationMs) {
      await page.waitForTimeout(100);
      // Keep full scene/configuration in the browser; copying it every poll adds benchmark overhead.
      const sample = await page.evaluate(initial => {
         const snapshot = window.__canvasDebug;
         const changed = snapshot && ((snapshot.options !== initial.options && JSON.stringify(snapshot.options) !== JSON.stringify(initial.options)) ||
            (snapshot.scenario !== initial.scenario && JSON.stringify(snapshot.scenario) !== JSON.stringify(initial.scenario)));
         return { hidden: document.hidden, changed,
            snapshot: snapshot ? { sampledAt: snapshot.sampledAt, debugStartedAt: snapshot.debugStartedAt, debugElapsedMs: snapshot.debugElapsedMs, metrics: snapshot.metrics, hardware: snapshot.hardware, peaks: snapshot.peaks } : null };
      }, expectedHandle);
      if (sample.hidden || !sample.snapshot) throw new Error("Debugging closed or tab hidden during measurement.");
      const snapshot = sample.snapshot;
      if (snapshot.debugStartedAt !== initial.debugStartedAt || !Number.isFinite(snapshot.debugElapsedMs) || snapshot.debugElapsedMs < 0) {
         throw new Error("Debugging session restarted or session timing is unavailable during measurement.");
      }
      if (sample.changed) {
         throw new Error("Scene or debug settings changed during measurement. Repeat with a fixed workload.");
      }
      if (snapshot.hardware && snapshot.hardware.sampledAt !== lastHardware) {
         hardwareSamples.push(snapshot.hardware);
         lastHardware = snapshot.hardware.sampledAt;
      }
      if (snapshot.sampledAt === last) continue;
      last = snapshot.sampledAt;
      samples.push({ elapsedMs: Date.now() - started, sampledAt: snapshot.sampledAt,
         debugElapsedMs: snapshot.debugElapsedMs,
         metrics: snapshot.metrics, hardware: snapshot.hardware, sessionPeaks: snapshot.peaks });
   }
   if (samples.length < 2 || Date.now() - last > 3000) throw new Error("Insufficient or stale canvas telemetry; no valid benchmark produced.");
   if (errors.length) throw new Error(`Page errors: ${errors.join("; ")}`);
   const summary = summarize(samples.map(sample => ({ ...sample, hardware: null })));
   const hardwareSummary = summarize(hardwareSamples.map(hardware => ({ metrics: {}, hardware })));
   Object.assign(summary, hardwareSummary);
   const report = { schemaVersion: 1, startedAt, durationMs, actualDurationMs: Date.now() - started, warmupMs,
      debugStartedAt: initial.debugStartedAt,
      environment: { ...environment, browserVersion: browser.version(), headless: values.headless },
      scenario: initial.scenario, options: initial.options,
      ...(workload ? { workload } : {}),
      workloadHash: createHash("sha256").update(JSON.stringify({ scenario: initial.scenario, options: initial.options, ...(workload ? { workload } : {}) })).digest("hex"),
      summary, stallsDuringCapture: Math.max(0, samples.at(-1).metrics.stalls - initial.metrics.stalls),
      samples, hardwareSamples,
      notes: ["Statistics aggregate ~500 ms debug windows; p95.p95 is not an all-frame p95.",
         "debugStartedAt is the debugging entry Unix timestamp in ms; samples.debugElapsedMs measures time since entry, including warmup, while elapsedMs measures time since capture began.",
         "Session peaks include warmup; summary maxima cover only capture samples.",
         "Hardware sensors belong to the server machine and include other applications; JS heap belongs to the page.",
         "GPU utilization depends on power state and clocks: inspect hardwareSamples.gpus performanceState, graphicsClockMHz, memoryClockMHz and powerWatts alongside frame timings.",
         "Missing/unsupported metrics remain null in samples and absent from summaries.",
         "Scene animations and random effects are live; repeat runs and compare their variation."] };
   if (baseline) report.comparison = compareReports(baseline, report);
   await mkdir(path.dirname(values.out), { recursive: true });
   await writeFile(values.out, JSON.stringify(report, null, 2) + "\n");
   console.log(JSON.stringify({ out: path.resolve(values.out), samples: samples.length, summary, comparison: report.comparison }, null, 2));
} finally {
   await browser.close();
}
