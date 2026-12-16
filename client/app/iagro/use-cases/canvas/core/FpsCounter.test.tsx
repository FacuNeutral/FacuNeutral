// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useFpsVisibility } from "../state/fpsVisibility";
import { useAdminMode, useAdminModeShortcut } from "@/main/zustand/adminMode";
import FpsCounter from "./FpsCounter";

vi.mock("../development/debug/useHardwareTelemetry", () => ({ default: () => ({ gpus: [{ index: 0, name: "Test GPU", utilizationPercent: 31 }] }) }));
afterEach(() => { cleanup(); useAdminMode.setState({ enabled: false }); vi.useRealTimers(); });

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
   useAdminModeShortcut();
   return useFpsVisibility(ready) ? <FpsCounter cameraRef={{ current: null }} initialZoom={80} metricsRef={{ current: null }} /> : null;
}

it("shows the ready viewport HUD only in admin mode and ignores Ctrl+Alt+R", () => {
   const press = (key: string) => fireEvent.keyDown(window, { ctrlKey: true, altKey: true, key });
   const toggleAdmin = () => { for (let i = 0; i < 3; i++) press("a"); };
   const { rerender } = render(<TestViewport ready />);
   press("r");
   expect(screen.queryByText(/ FPS$/)).toBeNull();
   toggleAdmin();
   expect(screen.getByText(/ FPS$/)).toBeTruthy();
   press("r");
   expect(screen.getByText(/^Ram:/).textContent).toContain("N/D");
   rerender(<TestViewport ready={false} />);
   expect(screen.queryByText(/ FPS$/)).toBeNull();
   rerender(<TestViewport ready />);
   expect(screen.getByText(/ FPS$/)).toBeTruthy();
   toggleAdmin();
   expect(screen.queryByText(/ FPS$/)).toBeNull();
   expect(screen.queryByText(/^Gpu:/)).toBeNull();
});
