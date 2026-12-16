// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { interpolateHour, useTransitionHour } from "./useTransitionHour";

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("scenario hour transitions", () => {
  it("crosses midnight by the shortest route and settles at the target", () => {
    expect(interpolateHour(23, 1, .5)).toBe(0);
    expect(interpolateHour(1, 23, .5)).toBe(0);
    expect(interpolateHour(18, 10, 1)).toBe(10);
  });

  it("retargets from the currently displayed hour and cancels obsolete frames", () => {
    let now = 0, id = 0;
    const callbacks = new Map<number, FrameRequestCallback>();
    vi.spyOn(performance, "now").mockImplementation(() => now);
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { callbacks.set(++id, callback); return id; });
    vi.stubGlobal("cancelAnimationFrame", (key: number) => callbacks.delete(key));
    const step = (time: number) => act(() => {
      now = time;
      const pending = [...callbacks.values()]; callbacks.clear();
      pending.forEach(callback => callback(time));
    });
    const { result, rerender, unmount } = renderHook(({ target, seconds }) => useTransitionHour(target, seconds), { initialProps: { target: 10, seconds: 1 } });
    rerender({ target: 18, seconds: 1 });
    step(500);
    expect(result.current).toBe(14);
    rerender({ target: 12, seconds: 1 });
    step(1000);
    expect(result.current).toBe(13);
    step(1500);
    expect(result.current).toBe(12);
    expect(callbacks.size).toBe(0);
    rerender({ target: 20, seconds: 0 });
    step(1501);
    expect(result.current).toBe(20);
    unmount();
  });
});
