import { afterEach, describe, expect, it, vi } from "vitest";
import savedDefaults from "../data/scneraies.json";
import { controlsDatabaseSchema } from "../data/scenarioControls";

const defaults = controlsDatabaseSchema.parse(savedDefaults);

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

describe("automatic control persistence", () => {
   it("flushes edits made during an in-flight save and keeps other profiles intact", async () => {
      const writes: typeof defaults[] = [];
      let release: () => void = () => {};
      const pending = new Promise<void>(resolve => { release = resolve; });
      vi.stubGlobal("fetch", vi.fn(async (_url, options) => {
         if (!options) return new Response(JSON.stringify(defaults));
         writes.push(JSON.parse(options.body));
         if (writes.length === 1) await pending;
         return new Response('{"ok":true}');
      }));
      const { useScenarioControls } = await import("./scenarioControlsStore");
      await useScenarioControls.getState().load();
      useScenarioControls.getState().patch("storm", { hour: 2, hourTransitionSeconds: 2.5, celestialBodies: false, celestialOpacity: 1 });
      useScenarioControls.getState().patch("storm", { hour: 3, infrared: "result", portraitCharacter: "farmer-rain", portraitAnimation: "none", portraitEvent: "straw" });
      useScenarioControls.getState().select("storm");
      release();
      await useScenarioControls.getState().save();
      expect(writes).toHaveLength(2);
      expect(writes[1].selected).toBe("storm");
      expect(writes[1].profiles.storm.hour).toBe(3);
      expect(writes[1].profiles.storm).toMatchObject({ hourTransitionSeconds: 2.5, celestialBodies: false, celestialOpacity: 1 });
      expect(writes[1].profiles.storm.infrared).toBe("result");
      expect(writes[1].profiles.storm).toMatchObject({ portraitCharacter: "farmer-rain", portraitAnimation: "none", portraitEvent: "straw" });
      expect(writes[1].profiles.general).toEqual(defaults.profiles.general);
      expect(useScenarioControls.getState().status).toBe("saved");
   });
   it("retains unsaved edits after a failed write and allows retry", async () => {
      const request = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(defaults)))
         .mockResolvedValueOnce(new Response("failed", { status: 500 }))
         .mockResolvedValueOnce(new Response('{"ok":true}'));
      vi.stubGlobal("fetch", request);
      const { useScenarioControls } = await import("./scenarioControlsStore");
      await useScenarioControls.getState().load();
      useScenarioControls.getState().patch("general", { hour: 5 });
      await useScenarioControls.getState().save();
      expect(useScenarioControls.getState().status).toBe("error");
      expect(useScenarioControls.getState().database.profiles.general.hour).toBe(5);
      await useScenarioControls.getState().save();
      expect(useScenarioControls.getState().status).toBe("saved");
   });
   it("prevents overwriting saved profiles with defaults when initial loading fails", async () => {
      const request = vi.fn().mockRejectedValueOnce(new Error("Offline"))
         .mockResolvedValueOnce(new Response(JSON.stringify(defaults)));
      vi.stubGlobal("fetch", request);
      const { useScenarioControls } = await import("./scenarioControlsStore");
      await useScenarioControls.getState().load();
      expect(useScenarioControls.getState().loaded).toBe(false);
      useScenarioControls.getState().patch("general", { hour: 5 });
      expect(request).toHaveBeenCalledTimes(1);
      await useScenarioControls.getState().load();
      expect(useScenarioControls.getState().loaded).toBe(true);
      expect(useScenarioControls.getState().database.profiles.general).toEqual(defaults.profiles.general);
   });
});
