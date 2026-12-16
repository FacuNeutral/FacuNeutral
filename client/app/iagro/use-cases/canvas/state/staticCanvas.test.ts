import { afterEach, expect, it, vi } from "vitest";
import { useScenarioControls } from "./scenarioControlsStore";
import { useStages } from "./stagesStore";
import { loadAppearanceSettings } from "./appearanceSettings";
import { initialPortraitDatabase } from "./portraitAnimations";
import { resolveReducedPortrait } from "../../assets/images/chat/farmer-v1/resource";

vi.mock("../../staticCanvas", () => ({ staticCanvas: true }));

afterEach(() => vi.unstubAllGlobals());

it("loads scenario controls and stages without a Vite server", async () => {
   const request = vi.fn();
   vi.stubGlobal("fetch", request);
   await Promise.all([useScenarioControls.getState().load(), useStages.getState().load(), loadAppearanceSettings()]);
   expect(useScenarioControls.getState()).toMatchObject({ loaded: true, status: "readonly" });
   expect(useStages.getState()).toMatchObject({ loaded: true, status: "readonly" });
   await Promise.all([useScenarioControls.getState().save(), useStages.getState().save()]);
   expect(request).not.toHaveBeenCalled();
});

it("resolves every bundled portrait frame including the system developer", () => {
   const id = useScenarioControls.getState().database.profiles.system.portraitCharacter;
   expect(initialPortraitDatabase.characters.find(c => c.id === id)?.name).toBe("dev");
   for (const character of initialPortraitDatabase.characters) {
      for (const frame of character.frames) {
         expect(resolveReducedPortrait(frame.reduced.split("#")[0]), frame.reduced).toBeTruthy();
      }
   }
});
