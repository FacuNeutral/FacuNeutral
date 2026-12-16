// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { type WeatherMode, weatherSettings } from "./weatherMode";
import { useWeatherTransition } from "./useWeatherTransition";

const frame = vi.hoisted(() => ({ step: null as null | ((state: unknown, delta: number) => void), priority: 0 }));
vi.mock("@react-three/fiber", () => ({
   useFrame: (step: typeof frame.step, priority: number) => { frame.step = step; frame.priority = priority; },
}));

function advance(count = 600) {
   act(() => { for (let i = 0; i < count; i++) frame.step!({}, 1 / 60); });
}

describe("weather animation", () => {
   it("updates live weather before consumers without rendering React on animation frames", () => {
      let renders = 0;
      const { result, rerender } = renderHook(({ mode }: { mode: WeatherMode }) => {
         renders++;
         return useWeatherTransition(mode);
      }, { initialProps: { mode: "clear" as WeatherMode } });
      const live = result.current;
      rerender({ mode: "overcast" });
      const beforeFrames = renders;
      advance(1);
      expect(live.sun).toBeLessThan(1);
      expect(live.sun).toBeGreaterThan(weatherSettings("overcast").sun);
      advance();
      expect(live.sun).toBe(weatherSettings("overcast").sun);
      expect(live.fog).toBe(weatherSettings("overcast").fog);
      expect(result.current).toBe(live);
      expect(renders).toBe(beforeFrames);
      expect(frame.priority).toBeLessThan(0);
   });

   it("supports interrupted rain/hail transitions and returns exactly to clear", () => {
      const { result, rerender } = renderHook(({ mode, fog }: { mode: WeatherMode; fog: number }) => useWeatherTransition(mode, fog), {
         initialProps: { mode: "clear" as WeatherMode, fog: 0.8 },
      });
      rerender({ mode: "hailstorm", fog: 0.8 });
      advance(30);
      expect(result.current.rainAmount).toBeGreaterThan(0);
      expect(result.current.hailAmount).toBeGreaterThan(0);
      expect(result.current.fog).toBeGreaterThan(0);
      rerender({ mode: "drizzle", fog: 0 });
      advance();
      expect(result.current.rainAmount).toBe(1);
      expect(result.current.rainDensity).toBe(1 / 3);
      expect(result.current.hailAmount).toBe(0);
      expect(result.current.fog).toBe(0);
      rerender({ mode: "clear", fog: 0.8 });
      advance();
      expect(result.current.rainAmount).toBe(0);
      expect(result.current.hailAmount).toBe(0);
      expect(result.current.fog).toBe(0);
      expect(result.current.sun).toBe(1);
   });
});
