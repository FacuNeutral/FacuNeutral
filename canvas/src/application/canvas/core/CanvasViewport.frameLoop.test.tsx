// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CappedFrameLoop } from "./CanvasViewport";

const state = vi.hoisted(() => ({ advance: vi.fn(), clock: { elapsedTime: 0 } }));
vi.mock("@react-three/fiber", async importOriginal => ({
   ...await importOriginal<typeof import("@react-three/fiber")>(),
   useThree: (selector: (value: typeof state) => unknown) => selector(state),
}));

afterEach(() => { cleanup(); vi.restoreAllMocks(); state.advance.mockClear(); });

it.each([30, 60, 120, 144, 240])("caps a %i Hz display without speeding up animation time", hz => {
   let callback: FrameRequestCallback = () => undefined;
   vi.spyOn(performance, "now").mockReturnValue(0);
   vi.spyOn(window, "requestAnimationFrame").mockImplementation(next => { callback = next; return 1; });
   vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => undefined);
   render(<CappedFrameLoop active />);
   for (let frame = 1; frame <= hz * 2; frame++) callback(frame * 1000 / hz);
   expect(state.advance).toHaveBeenCalledTimes(Math.min(hz, 60) * 2);
   expect(state.advance.mock.lastCall?.[0]).toBeCloseTo(2, 5);
   expect(state.advance.mock.lastCall?.[1]).toBe(true);
});

it("cancels the loop while inactive and does not catch up after a stall", () => {
   let callback: FrameRequestCallback = () => undefined;
   vi.spyOn(performance, "now").mockReturnValue(0);
   const request = vi.spyOn(window, "requestAnimationFrame").mockImplementation(next => { callback = next; return 7; });
   const cancel = vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => undefined);
   const view = render(<CappedFrameLoop active />);
   callback(1000);
   expect(state.advance).toHaveBeenCalledTimes(1);
   view.rerender(<CappedFrameLoop active={false} />);
   expect(cancel).toHaveBeenCalledWith(7);
   expect(request).toHaveBeenCalledTimes(2);
});
