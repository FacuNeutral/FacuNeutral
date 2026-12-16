// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";

afterEach(() => { localStorage.clear(); window.history.replaceState(null, "", "/"); delete window.__canvasControls; });

it("applies explicit CLI settings before UI mounting, overriding saved preferences", async () => {
   localStorage.setItem("poultry-track:quick-render", JSON.stringify({ sceneMode: "full", effectsMode: "performance", sceneOverride: true }));
   window.history.replaceState(null, "", "/?renderMode=off&effectsMode=full");
   vi.resetModules();
   const { useQuickRenderSettings } = await import("./quickRenderSettings");
   expect(useQuickRenderSettings.getState().sceneMode).toBe("off");
   expect(window.__canvasControls.getState()).toEqual({ sceneMode: "off", effectsMode: "full", sceneOverride: true });
   expect(document.querySelector("canvas")).toBeNull();
});

it("changes live settings through the agent API and rejects invalid commands atomically", async () => {
   window.history.replaceState(null, "", "/?renderMode=off&effectsMode=full");
   vi.resetModules();
   await import("./quickRenderSettings");
   expect(window.__canvasControls.set({ sceneMode: "functional", effectsMode: "performance" })).toEqual({ sceneMode: "functional", effectsMode: "performance", sceneOverride: true });
   expect(window.location.search).toContain("effectsMode=performance");
   const set = window.__canvasControls.set as (value: unknown) => unknown;
   expect(() => set({ sceneMode: "full", effectsMode: "invalid" })).toThrow("Unknown effects mode");
   expect(window.__canvasControls.getState().sceneMode).toBe("functional");
});
