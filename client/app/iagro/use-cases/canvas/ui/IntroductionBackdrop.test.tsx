// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import IntroductionBackdrop from "./IntroductionBackdrop";

beforeEach(() => {
   vi.useFakeTimers();
   vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
   vi.stubGlobal("Image", class { src = ""; decode() { return Promise.resolve(); } });
   vi.stubGlobal("matchMedia", () => ({ matches: true }));
   vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => window.setTimeout(() => callback(performance.now()), 16));
   vi.stubGlobal("cancelAnimationFrame", (id: number) => window.clearTimeout(id));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

async function nextStage() {
   await act(async () => { await vi.advanceTimersByTimeAsync(1100); });
   await act(async () => { await vi.advanceTimersByTimeAsync(20); });
}

it("finishes every illustration in order when the first loading completes", async () => {
   const { container, rerender } = render(<IntroductionBackdrop progress={0} complete={false} />);
   const backdrop = container.querySelector(".introduction-backdrop")!;
   await act(async () => { await Promise.resolve(); });
   expect(backdrop.getAttribute("data-stage")).toBe("terrain");
   rerender(<IntroductionBackdrop progress={100} complete />);
   await nextStage();
   expect(backdrop.getAttribute("data-stage")).toBe("structures");
   await nextStage();
   expect(backdrop.getAttribute("data-stage")).toBe("entities");
   await act(async () => { await vi.advanceTimersByTimeAsync(10000); });
   expect(backdrop.getAttribute("data-stage")).toBe("entities");
   expect(backdrop.getAttribute("data-transitioning")).toBe("false");
});

it("returns directly to the final illustration after loading, even if the first animation was interrupted", async () => {
   const first = render(<IntroductionBackdrop progress={85} complete={false} />);
   await act(async () => { await Promise.resolve(); });
   await nextStage();
   expect(first.container.querySelector(".introduction-backdrop")?.getAttribute("data-stage")).toBe("structures");
   first.unmount();
   const { container } = render(<IntroductionBackdrop progress={100} complete />);
   const backdrop = container.querySelector(".introduction-backdrop")!;
   expect(backdrop.getAttribute("data-stage")).toBe("entities");
   await act(async () => { await vi.advanceTimersByTimeAsync(10000); });
   expect(backdrop.getAttribute("data-stage")).toBe("entities");
   expect(backdrop.getAttribute("data-transitioning")).toBe("false");
   expect(container.querySelector(".introduction-backdrop-outgoing")).toBeNull();
   expect(vi.getTimerCount()).toBe(0);
});

it("keeps the terrain while preparing and advances without skipping structures", async () => {
   const { container, rerender } = render(<IntroductionBackdrop progress={0} complete={false} />);
   const backdrop = container.querySelector(".introduction-backdrop")!;
   await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
   expect(backdrop.getAttribute("data-stage")).toBe("terrain");
   rerender(<IntroductionBackdrop progress={85} complete={false} />);
   await nextStage();
   expect(backdrop.getAttribute("data-stage")).toBe("structures");
   await nextStage();
   expect(backdrop.getAttribute("data-stage")).toBe("entities");
});
