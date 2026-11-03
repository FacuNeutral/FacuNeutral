// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import FpsCounter from "./FpsCounter";

vi.mock("../development/debug/useHardwareTelemetry", () => ({ default: () => ({ gpus: [{ index: 0, name: "Test GPU", utilizationPercent: 31 }] }) }));
afterEach(() => { cleanup(); vi.useRealTimers(); });

it("shows whole-device GPU percent and only page memory in decimal MB", () => {
   vi.useFakeTimers();
   render(<FpsCounter cameraRef={{ current: null }} initialZoom={80} metricsRef={{ current: { fps: 60, heapBytes: 50_000_000 } }} onVisibilityChange={() => undefined} />);
   act(() => vi.advanceTimersByTime(500));
   expect(screen.getByLabelText("Gpu: Test GPU").textContent).toBe("Gpu: 31 %");
   expect(screen.getByText(/^Ram:/).textContent).toBe("Ram: 50.0 MB");
   expect(screen.queryByText(/GPU 3D|ms\/frame|RAM buffers|MiB/)).toBeNull();
   expect(screen.getByText("60 FPS")).toBeTruthy();
});

it("keeps unavailable page memory unknown and toggles the readings with the existing shortcut", () => {
   const visibility = vi.fn();
   render(<FpsCounter cameraRef={{ current: null }} initialZoom={80} metricsRef={{ current: null }} onVisibilityChange={visibility} />);
   expect(screen.getByText(/^Ram:/).textContent).toContain("N/D");
   fireEvent.keyDown(window, { ctrlKey: true, altKey: true, code: "KeyR" });
   expect(screen.queryByText(/^Gpu:/)).toBeNull();
   expect(visibility).toHaveBeenLastCalledWith(false);
});
