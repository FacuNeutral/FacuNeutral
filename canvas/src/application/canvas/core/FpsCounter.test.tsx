// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useFpsVisibility } from "../state/fpsVisibility";
import FpsCounter, { FpsShortcut } from "./FpsCounter";

vi.mock("../development/debug/useHardwareTelemetry", () => ({ default: () => ({ gpus: [{ index: 0, name: "Test GPU", utilizationPercent: 31 }] }) }));
afterEach(() => { cleanup(); vi.useRealTimers(); });

it("shows whole-device GPU percent and only page memory in decimal MB", () => {
   vi.useFakeTimers();
   render(<FpsCounter cameraRef={{ current: null }} initialZoom={80} metricsRef={{ current: { fps: 60, heapBytes: 50_000_000 } }} />);
   act(() => vi.advanceTimersByTime(500));
   expect(screen.getByLabelText("Gpu: Test GPU").textContent).toBe("Gpu: 31 %");
   expect(screen.getByText(/^Ram:/).textContent).toBe("Ram: 50.0 MB");
   expect(screen.queryByText(/GPU 3D|ms\/frame|RAM buffers|MiB/)).toBeNull();
   expect(screen.getByText("60 FPS")).toBeTruthy();
});

function TestViewport({ ready }: { ready: boolean }) {
   const visible = useFpsVisibility(state => state.visible);
   return <>
      <FpsShortcut />
      {ready && visible && <FpsCounter cameraRef={{ current: null }} initialZoom={80} metricsRef={{ current: null }} />}
   </>;
}

it("starts hidden and restores each Ctrl+Alt+R choice after a reload", async () => {
   const shortcut = { ctrlKey: true, altKey: true, code: "KeyR", key: "r" };
   const { rerender } = render(<TestViewport ready />);
   expect(screen.queryByText(/ FPS$/)).toBeNull();
   rerender(<TestViewport ready={false} />);
   fireEvent.keyDown(window, shortcut);
   fireEvent.keyDown(window, { ...shortcut, repeat: true });
   rerender(<TestViewport ready />);
   expect(screen.getByText(/ FPS$/)).toBeTruthy();
   expect(screen.getByText(/^Ram:/).textContent).toContain("N/D");
   vi.resetModules();
   expect((await import("../state/fpsVisibility")).useFpsVisibility.getState().visible).toBe(true);
   fireEvent.keyDown(window, shortcut);
   expect(screen.queryByText(/ FPS$/)).toBeNull();
   expect(screen.queryByText(/^Gpu:/)).toBeNull();
   vi.resetModules();
   expect((await import("../state/fpsVisibility")).useFpsVisibility.getState().visible).toBe(false);
});
