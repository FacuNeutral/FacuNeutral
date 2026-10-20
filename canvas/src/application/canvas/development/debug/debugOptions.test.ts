import { describe, expect, it } from "vitest";
import type { Scenario } from "../../data/scenarioSchema";
import { createDebugOptions, debugScenario, debugAtmosphere, disableAllDebugChecks, DEBUG_EFFECTS, DEBUG_LAYERS } from "./debugOptions";
import { WEATHER_MODES, weatherSettings } from "../../environment/weather/weatherMode";
import { debugSettingsSchema, createDebugSettings } from "./debugSettings";

const source: Scenario = {
   id: "testing", name: "Debug isolation", tiles: 4, hour: 12, ground: "grass",
   objects: [
      { id: "hen", object: "chicken", position: [0, 0, 0], size: 1, rotation: 0, free: false },
      { id: "lamp", object: "path-lantern", position: [0, 0, 0], size: 1, rotation: 0, free: false },
      { id: "wall", object: "enclosure", variant: "wall", position: [0, 0, 0], size: 1, rotation: 0, free: false },
      { id: "gate", object: "enclosure", variant: "gate", position: [0, 0, 0], size: 1, rotation: 0, free: false },
      { id: "fan", object: "fan", position: [0, 0, 0], size: 1, rotation: 0, free: false, fanDustAmount: 0.7 },
   ],
};

describe("render-only debugging overrides", () => {
   it.each(WEATHER_MODES)("applies %s without changing authored atmosphere settings", weather => {
      const atmosphere = { effects: { enabled: false, intensity: 0.2 }, particles: { enabled: false, amount: 0, wind: 0 }, weather: "clear" as const, fog: 0 };
      const before = structuredClone(atmosphere);
      const rendered = debugAtmosphere(atmosphere, { ...createDebugOptions(), weather });
      expect(rendered.weather).toBe(weather);
      expect(rendered.fog).toBeUndefined();
      expect(weatherSettings(rendered.weather)).toBe(weatherSettings(weather));
      expect(rendered.effects).toMatchObject(atmosphere.effects);
      expect(rendered.particles).toEqual(atmosphere.particles);
      expect(atmosphere).toEqual(before);
      expect(debugAtmosphere(atmosphere, createDebugOptions())).toMatchObject(atmosphere);
      expect(debugAtmosphere(atmosphere, null)).toMatchObject(atmosphere);
   });

   it("supports weather overrides on scenarios without authored atmosphere", () => {
      expect(debugAtmosphere(undefined, { ...createDebugOptions(), weather: "hailstorm" }).weather).toBe("hailstorm");
      expect(debugAtmosphere(undefined, createDebugOptions()).weather).toBeUndefined();
   });

   it("loads older debugging JSON with original weather and rejects unknown weather", () => {
      const saved = createDebugSettings();
      const { weather: _current, ...current } = saved.current;
      const { weather: _defaults, ...defaults } = saved.defaults;
      expect(debugSettingsSchema.parse({ ...saved, current, defaults })).toEqual(saved);
      expect(debugSettingsSchema.safeParse({ ...saved, current: { ...current, weather: "unknown" } }).success).toBe(false);
   });

   it("disables every checkbox while retaining numerical rendering controls", () => {
      const options = { ...createDebugOptions(), dpr: 0.75, shadowSize: 1024 };
      const disabled = disableAllDebugChecks(options, ["chicken", "path-lantern"]);
      expect(disabled.hiddenLayers).toEqual(Object.keys(DEBUG_LAYERS));
      expect(disabled.disabledEffects).toEqual(Object.keys(DEBUG_EFFECTS));
      expect(disabled.hiddenGroups).toEqual(expect.arrayContaining(["chicken", "path-lantern", "terrain:tall-grass", "river-plants", "pen-litter", "aquatic-wildlife"]));
      expect([disabled.plainGround, disabled.dryWater, disabled.hideBorders]).toEqual([true, true, true]);
      expect(disabled.dpr).toBe(0.75); expect(disabled.shadowSize).toBe(1024);
      expect(options.hiddenLayers).toEqual([]);
   });
   it("combines layer and group exclusions without changing the source scenario", () => {
      const before = JSON.stringify(source);
      const options = { ...createDebugOptions(), hiddenLayers: ["entities" as const], hiddenGroups: ["path-lantern", "enclosure:wall"] };
      const rendered = debugScenario(source, options);
      expect(rendered.objects.map(object => object.id)).toEqual(["gate", "fan"]);
      expect(JSON.stringify(source)).toBe(before);
      expect(rendered.terrainCells).toBe(source.terrainCells);
   });

   it("restores original settings when starting a fresh session", () => {
      const options = createDebugOptions();
      options.hiddenGroups.push("path-lantern");
      options.disabledEffects.push("fanEffects");
      expect(debugScenario(source, options).objects.find(object => object.id === "fan")?.fanDustAmount).toBe(0);
      const restored = debugScenario(source, createDebugOptions());
      expect(restored.objects).toEqual(source.objects);
      expect(restored.objects.find(object => object.id === "fan")?.fanDustAmount).toBe(0.7);
   });

   it("preserves individual group choices while a layer is disabled", () => {
      const options = createDebugOptions();
      options.hiddenGroups = ["path-lantern"];
      options.hiddenLayers = ["structures"];
      expect(debugScenario(source, options).objects.some(object => object.object === "enclosure")).toBe(false);
      options.hiddenLayers = [];
      const restored = debugScenario(source, options);
      expect(restored.objects.some(object => object.object === "enclosure")).toBe(true);
      expect(restored.objects.some(object => object.object === "path-lantern")).toBe(false);
   });
});
