// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import CanvasResolutionBoundary from "./CanvasResolutionBoundary";
import { Vector2 } from "three";
import { canvasResolution, limitCanvasRenderer } from "./canvasResolution";

afterEach(() => {
   cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers();
   Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
   Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
});

it.each([[1280, 0.5], [1920, 2], [3840, 2], [7680, 1.25], [960, 2]])(
   "caps layout and physical render width for width %s and DPR %s", (width, requestedDpr) => {
      const result = canvasResolution(width, requestedDpr);
      expect(result.containerWidth).toBeLessThanOrEqual(1920);
      expect(result.containerWidth * result.dpr).toBeLessThanOrEqual(1920);
      expect(result.dpr).toBeLessThanOrEqual(requestedDpr);
   },
);

it("never allocates an oversized buffer, even between DPR and size changes", () => {
   let width = 300, height = 150, dpr = 1;
   const allocations: number[] = [];
   const renderer = {
      getSize: (target: Vector2) => target.set(width, height),
      getPixelRatio: () => dpr,
      setSize: (nextWidth: number, nextHeight: number, updateStyle = true) => {
         void updateStyle;
         width = nextWidth; height = nextHeight; allocations.push(Math.floor(width * dpr));
      },
      setPixelRatio: (value: number) => { dpr = value; renderer.setSize(width, height, false); },
      setDrawingBufferSize: (nextWidth: number, nextHeight: number, value: number) => {
         width = nextWidth; height = nextHeight; dpr = value; allocations.push(Math.floor(width * dpr));
      },
   };
   limitCanvasRenderer(renderer);
   renderer.setPixelRatio(2);
   renderer.setSize(3840, 2160);
   expect(width * dpr).toBe(1920);
   renderer.setPixelRatio(2);
   renderer.setSize(960, 540);
   expect(dpr).toBe(2);
   expect(width * dpr).toBe(1920);
   renderer.setSize(7680, 4320);
   renderer.setDrawingBufferSize(3840, 2160, 4);
   expect(width * dpr).toBe(1920);
   renderer.setPixelRatio(0.5);
   renderer.setSize(1280, 720);
   expect(dpr).toBe(0.5);
   expect(allocations.every(value => value <= 1920)).toBe(true);
});

it("recalculates on resize and browser zoom, closes the modal and preserves the saved quality ceiling", () => {
   vi.useFakeTimers();
   let width = 3840;
   let observeResize = () => {};
   vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => width);
   Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute("open", ""); } });
   Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute("open"); } });
   vi.stubGlobal("ResizeObserver", class {
      constructor(callback: () => void) { observeResize = callback; }
      observe() {}
      disconnect() {}
   });
   const content = (dpr: number) => <output aria-label="Applied DPR">{dpr}</output>;
   const { rerender } = render(<CanvasResolutionBoundary requestedDpr={2}>{content}</CanvasResolutionBoundary>);
   expect(screen.getByLabelText("Applied DPR").textContent).toBe("1");
   expect(screen.getByRole("alertdialog").textContent).toContain("Haciendo zoom automático…");
   act(() => vi.advanceTimersByTime(750));
   expect(screen.queryByRole("alertdialog")).toBeNull();
   width = 960;
   act(() => observeResize());
   expect(screen.getByLabelText("Applied DPR").textContent).toBe("2");
   expect(screen.queryByRole("alertdialog")).toBeNull();
   width = 1600;
   act(() => window.dispatchEvent(new Event("resize")));
   expect(screen.getByLabelText("Applied DPR").textContent).toBe("1.2");
   expect(screen.getByRole("alertdialog")).toBeTruthy();
   rerender(<CanvasResolutionBoundary requestedDpr={0.5}>{content}</CanvasResolutionBoundary>);
   expect(screen.getByLabelText("Applied DPR").textContent).toBe("0.5");
   expect(screen.queryByRole("alertdialog")).toBeNull();
});
