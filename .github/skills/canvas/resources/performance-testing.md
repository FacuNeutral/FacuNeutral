# Canvas performance testing

Use this workflow when the user asks to measure or optimize canvas performance. The collector reads the same unrounded telemetry as the debugging panel; do not scrape formatted DOM text.

## Capture and compare

1. Read the canvas README and inspect the working tree. Preserve existing scene and debug settings. Start the local Vite server from `canvas/` with `npm run dev` if needed; default URL is `http://localhost:8080`. The hardware endpoint is available in development and preview.
2. From `canvas/`, capture a baseline before changing code:

   ```sh
   npm run test:performance -- --url http://localhost:8080 --warmup 10 --duration 30 --out .canvas-test/performance/before.json
   ```

3. Inspect the JSON's `environment.renderer`. The default opens visible Chromium with its normal GPU configuration. Do not force SwiftShader or disable the GPU for a hardware benchmark. `--headless` is available for smoke checks; if software rendering is reported, describe the result as a functional capture check. Do not compare hardware and software rendering or headed and headless runs.
4. Identify the likely bottleneck from FPS, window p95, stalls, CPU/GPU timings, draw calls, resource counts and memory. Change one relevant behavior, then repeat:

   ```sh
   npm run test:performance -- --url http://localhost:8080 --warmup 10 --duration 30 --out .canvas-test/performance/after.json --baseline .canvas-test/performance/before.json
   ```

5. Inspect `comparison.comparable` and `comparison.mismatches`. A different scene, debug configuration, viewport, browser, renderer, warmup or duration invalidates a direct comparison. Intentional quality changes can still be compared as a stated tradeoff; describe them explicitly. Keep the camera, machine, scene, resolution and background workload consistent. The isolated browser starts from the normal debugging camera and uses editor mode when the sandbox is enabled. The collector does not edit persistent debug controls.
6. Repeat representative runs (prefer three per version) and report variation. Live animations and random effects are not deterministic replays. If optimizing an interaction or a different scene/camera, extend the collector with an explicit repeatable workload; the default covers a stationary view of the scene supplied to debugging. Report paths to before/after artifacts and measured deltas, with visual quality changes and unsupported readings. Model changes still require live Model Test Lab verification.

## Report contract and limits

- `schemaVersion: 1`; `scenario` contains the full scene configuration, `options` the active debug controls, `workloadHash` their SHA-256. `environment` records viewport, drawing buffer, device scale, browser version, user agent and WebGL renderer/vendor.
- `samples` contains elapsed time, source timestamp, all `DebugMetrics` fields, latest hardware reading, and `sessionPeaks`. Metrics include FPS, p95 frame ms, cumulative stalls above 50 ms, scene/rendered triangles, calls, textures, geometries, DPR, CPU/GPU frame ms, GPU timing support, page heap/limit MiB and minimum geometry/instance buffer MiB.
- `hardwareSamples` records new hardware timestamps at the native polling cadence (~3 seconds), without counting repeated cached readings as independent observations. Each device retains index, name, utilization, used/total VRAM, temperature and driver thermal limit where supported. These sensors describe the server machine and include other applications.
- `summary` gives count/min/max/mean/p95 of available numeric readings. It excludes unsupported GPU timings and unavailable/nonfinite readings; absent sensors never become zero. Raw samples retain nulls and availability flags. A capture shorter than the hardware polling interval can have no new hardware summary.
- Debug readings aggregate approximately 500 ms windows. `summary.p95.p95` is a percentile of window p95 values, not the p95 of all captured frames. FPS is the distribution of window averages. Use `stallsDuringCapture` for the interval's stalls; raw `metrics.stalls` and `sessionPeaks` include warmup. Summary maxima apply only to capture samples.
- CPU/GPU frame measurements are milliseconds, not hardware utilization. Page heap is shared with the UI; buffer RAM is a lower bound; texture/geometries fields are counts. GPU timers and Chromium heap estimates can be unavailable. A remote URL's hardware sensors belong to the remote server.
- Scene/settings changes, hidden tabs, stale telemetry, page errors or insufficient samples fail the run. Output defaults to git-ignored `.canvas-test/performance/latest.json`. Reports are measurements, not automatic pass/fail budgets; never claim an improvement solely because the command exited successfully.
