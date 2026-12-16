// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import LiveValue from "./LiveValue";

const motions: { element: HTMLElement; frames: Keyframe[] }[] = [];
let reducedMotion = false;
const originalAnimate = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "animate");

beforeEach(() => {
   vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
   reducedMotion = false;
   motions.length = 0;
   vi.stubGlobal("matchMedia", () => ({ matches: reducedMotion, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
   Object.defineProperty(HTMLElement.prototype, "animate", { configurable: true, value: vi.fn(function (this: HTMLElement, frames: Keyframe[]) {
      motions.push({ element: this, frames: frames as Keyframe[] });
      return { cancel: vi.fn(), onfinish: null } as unknown as Animation;
   }) });
});

afterEach(() => {
   cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers();
   if (originalAnimate) Object.defineProperty(HTMLElement.prototype, "animate", originalAnimate);
   else delete HTMLElement.prototype.animate;
});

it("moves only a changed decimal digit and keeps other digits and the comma stationary", () => {
   const { container, rerender } = render(<LiveValue value={27.6} />);
   const digits = [...container.querySelectorAll(".farm-value-digit")];
   const separator = container.querySelector(".farm-value-separator");
   rerender(<LiveValue value={27.7} />);
   expect(motions).toHaveLength(2);
   expect(motions.every(motion => motion.element.parentElement === digits[2])).toBe(true);
   expect(container.querySelectorAll(".farm-value-digit")[0]).toBe(digits[0]);
   expect(container.querySelectorAll(".farm-value-digit")[1]).toBe(digits[1]);
   expect(container.querySelector(".farm-value-separator")).toBe(separator);
   expect(motions[0].frames[1].transform).toBe("translateY(-100%)");
   expect(container.querySelector(".sr-only")?.textContent).toBe("27,7");
});

it("does not roll an unchanged unit when only the tens change", () => {
   const { container, rerender } = render(<LiveValue value={10} />);
   const tens = container.querySelector(".farm-value-digit");
   rerender(<LiveValue value={20} />);
   expect(motions).toHaveLength(2);
   expect(motions.every(motion => motion.element.parentElement === tens)).toBe(true);
});

it("uses the numeric direction for carries and downward changes", () => {
   const { rerender } = render(<LiveValue value={19} />);
   rerender(<LiveValue value={20} />);
   expect(motions).toHaveLength(4);
   expect(motions.filter((_, index) => index % 2 === 0).every(motion => motion.frames[1].transform === "translateY(-100%)")).toBe(true);
   motions.length = 0;
   rerender(<LiveValue value={19} />);
   act(() => vi.advanceTimersByTime(750));
   expect(motions).toHaveLength(4);
   expect(motions.filter((_, index) => index % 2 === 0).every(motion => motion.frames[1].transform === "translateY(100%)")).toBe(true);
});

it("preserves unit positions when the number gains digits and honors reduced motion", () => {
   const { container, rerender } = render(<LiveValue value={99} />);
   const units = container.querySelectorAll(".farm-value-digit")[1];
   rerender(<LiveValue value={100} />);
   expect(container.querySelectorAll(".farm-value-digit")[2]).toBe(units);
   expect(motions).toHaveLength(4);
   reducedMotion = true;
   motions.length = 0;
   rerender(<LiveValue value={101} />);
   act(() => vi.advanceTimersByTime(750));
   expect(motions).toHaveLength(0);
   expect(container.querySelector(".farm-value-counter")?.textContent).toBe("101");
});

it("coalesces rapid changes every 750 ms and flushes the final value", () => {
   const { container, rerender, unmount } = render(<LiveValue value={30} />);
   const reading = () => container.querySelector(".sr-only")?.textContent;
   rerender(<LiveValue value={29.9} />);
   expect(reading()).toBe("29,9");
   act(() => vi.advanceTimersByTime(200));
   rerender(<LiveValue value={29.8} />);
   act(() => vi.advanceTimersByTime(200));
   rerender(<LiveValue value={29.7} />);
   act(() => vi.advanceTimersByTime(200));
   rerender(<LiveValue value={29.6} />);
   expect(reading()).toBe("29,9");
   act(() => vi.advanceTimersByTime(149));
   expect(reading()).toBe("29,9");
   act(() => vi.advanceTimersByTime(1));
   expect(reading()).toBe("29,6");
   act(() => vi.advanceTimersByTime(100));
   rerender(<LiveValue value={27.6} />);
   act(() => vi.advanceTimersByTime(650));
   expect(reading()).toBe("27,6");
   rerender(<LiveValue value={27.5} />);
   unmount();
   expect(vi.getTimerCount()).toBe(0);
});
