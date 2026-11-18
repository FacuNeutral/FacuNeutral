// @vitest-environment jsdom
import { useEffect, type ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import CanvasDebugMode from "./CanvasDebugMode";
import { createDebugOptions } from "./debugOptions";
import type { DebugMetrics } from "./DebugMetrics";
import type { Scenario } from "../../data/scenarioSchema";

const renders = vi.hoisted(() => ({ viewport: vi.fn() }));
vi.mock("../../core/CanvasViewport", () => ({ default: ({ children }: { children: ReactNode }) => { renders.viewport(); return children; } }));
vi.mock("../../scene/EditorScene", () => ({ default: () => null }));
vi.mock("./useHardwareTelemetry", () => ({ default: () => null }));
vi.mock("./useDebugSettings", () => ({ default: () => ({
   options: createDebugOptions(), ready: true, busy: false, status: "", update: vi.fn(), load: vi.fn(), action: vi.fn(),
}) }));
vi.mock("./DebugMetrics", () => ({ default: ({ onSample }: { onSample: (sample: DebugMetrics) => void }) => {
   useEffect(() => {
      const sample: DebugMetrics = {
         fps: 60, p95: 17, stalls: 0, sceneTriangles: 0, triangles: 0, calls: 0, textures: 0, geometries: 0, dpr: 1,
         cpuMs: 1, gpuMs: null, gpuTimingSupported: false, heapMiB: null, heapLimitMiB: null, sceneBuffersMiB: 0,
      };
      onSample(sample);
      const timer = setInterval(() => onSample(sample), 500);
      return () => clearInterval(timer);
   }, []);
   return null;
} }));

afterEach(() => { cleanup(); vi.useRealTimers(); });

it("counts from entry, exports sample timing, survives peak reset and starts over on reentry", async () => {
   vi.useFakeTimers();
   let now = 0;
   vi.spyOn(performance, "now").mockImplementation(() => now);
   const source = { name: "Timer test", objects: [] } as Scenario;
   const first = render(<CanvasDebugMode source={source} />);
   await act(async () => { await vi.dynamicImportSettled(); });
   const startedAt = window.__canvasDebug!.debugStartedAt;
   expect(screen.getByLabelText("Tiempo en debugging").textContent).toBe("00:00:00");
   const viewportRenders = renders.viewport.mock.calls.length;
   act(() => { now = 250; vi.advanceTimersByTime(250); });
   expect(renders.viewport).toHaveBeenCalledTimes(viewportRenders);
   act(() => { now = 65000; vi.advanceTimersByTime(1000); });
   expect(screen.getByLabelText("Tiempo en debugging").textContent).toBe("00:01:05");
   expect(JSON.parse(JSON.stringify(window.__canvasDebug))).toMatchObject({ debugStartedAt: startedAt, debugElapsedMs: 65000 });
   fireEvent.click(screen.getByRole("button", { name: "Reiniciar máximos" }));
   expect(window.__canvasDebug!.debugElapsedMs).toBe(65000);
   first.unmount();
   expect(window.__canvasDebug).toBeUndefined();
   render(<CanvasDebugMode source={source} />);
   expect(screen.getByLabelText("Tiempo en debugging").textContent).toBe("00:00:00");
   expect(window.__canvasDebug!.debugElapsedMs).toBe(0);
   expect(window.__canvasDebug!.debugStartedAt).toBeGreaterThan(startedAt);
   vi.restoreAllMocks();
});
