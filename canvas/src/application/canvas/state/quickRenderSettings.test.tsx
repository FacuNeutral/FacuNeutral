// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { DebugContext, DEBUG_EFFECTS, createDebugOptions, debugAtmosphere, debugScenario, useCanvasDebug } from "../development/debug/debugOptions";
import { useQuickRenderSettings } from "./quickRenderSettings";
import { useSceneOptimization } from "../scene/useSceneOptimization";
import type { Scenario } from "../data/scenarioSchema";

afterEach(() => {
   cleanup();
   useQuickRenderSettings.setState({ sceneMode: "full", effectsMode: "full", sceneOverride: false });
});

it("keeps time-of-day lighting and precipitation without fog, then restores the original debug configuration", () => {
   const original = { ...createDebugOptions(), multisampling: 8, disabledEffects: ["bloom" as const, "lighting" as const] };
   const { result } = renderHook(useCanvasDebug, { wrapper: ({ children }) => <DebugContext.Provider value={original}>{children}</DebugContext.Provider> });
   act(() => useQuickRenderSettings.getState().setEffectsMode("performance"));
   expect(result.current.disabledEffects).toEqual(Object.keys(DEBUG_EFFECTS).filter(effect => !["lighting", "rain", "hail", "infrared"].includes(effect)));
   expect(result.current.disabledEffects).toEqual(expect.arrayContaining(["fog", "mist", "groundDust"]));
   expect(result.current.multisampling).toBe(0);
   for (const mode of ["scanning", "result"] as const) {
      expect(debugAtmosphere({ infrared: { mode } } as Scenario["atmosphere"], result.current).infrared.mode).toBe(mode);
   }
   const source: Scenario = { id: "testing", name: "Test", tiles: 4, hour: 12, ground: "grass", objects: [
      { id: "camera", object: "sensor-camera", position: [0, 0, 0], size: 1, rotation: 0, free: false, cameraScan: true },
   ] };
   expect(debugScenario(source, result.current).objects[0].cameraScan).toBe(false);
   expect(source.objects[0].cameraScan).toBe(true);
   act(() => useQuickRenderSettings.getState().setEffectsMode("full"));
   expect(result.current).toBe(original);
});

it("crops functional terrain and restores all terrain even when the saved scenario uses a reduced mode", () => {
   const source: Scenario = { id: "testing", name: "Test", tiles: 20, hour: 12, ground: "grass", objects: [], optimization: {
      mode: "optimized", lineColor: "#a855f7", lineWidth: 2.5, protectedBounds: { minX: 0, maxX: 2, minZ: 0, maxZ: 3 },
   } };
   const { result } = renderHook(() => useSceneOptimization(source));
   act(() => useQuickRenderSettings.getState().setSceneMode("functional"));
   expect(result.current.terrainBounds).toEqual(source.optimization.protectedBounds);
   expect(result.current.showOutlines).toBe(false);
   act(() => useQuickRenderSettings.getState().setSceneMode("full"));
   expect(result.current.reduced).toBe(false);
   expect(source.optimization.mode).toBe("optimized");
});
