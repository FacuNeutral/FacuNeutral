import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDebugSettings } from "./debugSettings";
import { debugRepository } from "./debugRepository";
import { loadDebugRenderSettings, useDebugRenderStore } from "./debugRenderStore";

vi.mock("./debugRepository", () => ({ debugRepository: { load: vi.fn() } }));
beforeEach(() => { useDebugRenderStore.setState({ options: null }); vi.mocked(debugRepository.load).mockReset(); });
afterEach(() => { vi.unstubAllGlobals(); });

describe("render settings shared by every canvas mode", () => {
   it("loads the project JSON once and exposes the same options across mode mounts", async () => {
      const saved = createDebugSettings(); saved.current.dpr = 0.75; saved.current.hiddenLayers = ["entities"];
      vi.mocked(debugRepository.load).mockResolvedValue(saved);
      await Promise.all([loadDebugRenderSettings(), loadDebugRenderSettings()]);
      expect(useDebugRenderStore.getState().options).toEqual(saved.current);
      await loadDebugRenderSettings();
      expect(debugRepository.load).toHaveBeenCalledTimes(1);
      const changed = { ...saved.current, plainGround: true };
      useDebugRenderStore.getState().setOptions(changed);
      await loadDebugRenderSettings();
      expect(useDebugRenderStore.getState().options).toBe(changed);
   });
   it("does not overwrite a new control change with an older load response", async () => {
      const saved = createDebugSettings();
      let finish: (value: typeof saved) => void;
      vi.mocked(debugRepository.load).mockReturnValue(new Promise(resolve => { finish = resolve; }));
      const loading = loadDebugRenderSettings();
      const changed = { ...saved.current, dryWater: true };
      useDebugRenderStore.getState().setOptions(changed);
      finish!(saved); await loading;
      expect(useDebugRenderStore.getState().options).toBe(changed);
   });
   it("loads the shipped JSON on static hosting when the writable endpoint is unavailable", async () => {
      const saved = createDebugSettings(); saved.current.plainGround = true;
      vi.mocked(debugRepository.load).mockRejectedValue(new Error("No endpoint"));
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => saved }));
      await loadDebugRenderSettings();
      expect(useDebugRenderStore.getState().options).toEqual(saved.current);
   });
});
