// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CappedFrameLoop } from "./CanvasViewport";

const state = vi.hoisted(() => ({
   advance: vi.fn(),
   clock: { elapsedTime: 0 },
   gl: { autoClear: false, domElement: null as HTMLCanvasElement | null },
   viewport: { dpr: 1 },
}));
vi.mock("@react-three/fiber", async importOriginal => ({
   ...await importOriginal<typeof import("@react-three/fiber")>(),
   useThree: (selector: (value: typeof state) => unknown) => selector(state),
}));

afterEach(() => { cleanup(); vi.restoreAllMocks(); state.advance.mockClear(); });

function captureFrames() {
   state.gl.domElement = document.createElement("canvas");
   let callback: FrameRequestCallback = () => undefined;
   vi.spyOn(performance, "now").mockReturnValue(0);
   const request = vi.spyOn(window, "requestAnimationFrame").mockImplementation(next => { callback = next; return 7; });
   const cancel = vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => undefined);
   return { frame: (ms: number) => callback(ms), request, cancel };
}

it.each([30, 60, 120, 144, 240])("caps a %i Hz display without speeding up animation time", hz => {
   const { frame } = captureFrames();
   render(<CappedFrameLoop active prepared />);
   for (let index = 1; index <= hz * 2; index++) frame(index * 1000 / hz);
   expect(state.advance).toHaveBeenCalledTimes(Math.min(hz, 60) * 2);
   expect(state.advance.mock.lastCall?.[0]).toBeCloseTo(2, 5);
   expect(state.advance.mock.lastCall?.[1]).toBe(true);
});

it("retains all refreshes just below 60 Hz once the scene is ready", () => {
   const { frame } = captureFrames();
   render(<CappedFrameLoop active prepared />);
   for (let index = 1; index <= 1200; index++) frame(index * 1000 / 59.94 - (index % 2) * 0.4);
   expect(state.advance).toHaveBeenCalledTimes(1200);
   expect(state.advance.mock.lastCall?.[0]).toBeCloseTo(1200 / 59.94, 5);
});

it("keeps the original cadence while preparing the scene", () => {
   const { frame } = captureFrames();
   render(<CappedFrameLoop active />);
   frame(16.3);
   expect(state.advance).not.toHaveBeenCalled();
   frame(33.3);
   expect(state.advance).toHaveBeenCalledTimes(1);
});

it("cancels the loop while inactive and does not catch up after a stall", () => {
   const { frame, request, cancel } = captureFrames();
   const view = render(<CappedFrameLoop active />);
   frame(1000);
   expect(state.advance).toHaveBeenCalledTimes(1);
   view.rerender(<CappedFrameLoop active={false} />);
   expect(cancel).toHaveBeenCalledWith(7);
   expect(request).toHaveBeenCalledTimes(2);
});
