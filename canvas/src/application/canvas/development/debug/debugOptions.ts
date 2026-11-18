import { createContext, useContext } from "react";
import type { Scenario, SceneObject } from "../../data/scenarioSchema";
import { VEGETATION_TYPES } from "../../shared/terrainVegetation";
import { resolveAtmosphere } from "../../environment/atmosphere";
import type { WeatherMode } from "../../environment/weather/weatherMode";
import { useMemo } from "react";
import { useQuickRenderSettings } from "../../state/quickRenderSettings";

export const DEBUG_LAYERS = {
   entities: "Entidades", equipment: "Construcción y equipamiento", structures: "Estructuras", environment: "Entorno",
} as const;
export type DebugLayer = keyof typeof DEBUG_LAYERS;
export const DEBUG_EFFECTS = {
   lighting: "Iluminación y fondo", shadows: "Sombras", grade: "Coloración y luz solar", ao: "Oclusión ambiental (AO)",
   bloom: "Bloom / resplandor", vignette: "Viñeta", toneMapping: "Mapeo de tonos", grain: "Grano de película", smoothing: "Suavizado FXAA",
   wind: "Viento de vegetación", particles: "Partículas de viento", rain: "Lluvia", hail: "Granizo", mist: "Neblina de partículas",
   fog: "Difusión / niebla", groundDust: "Polvo sobre el suelo", puddles: "Charcos", lanternLights: "Luces de farolas", fanEffects: "Luz y polvo de ventiladores",
   infrared: "Visión infrarroja", sensorEffects: "Luces y escaneo de sensores",
} as const;
export type DebugEffect = keyof typeof DEBUG_EFFECTS;
export interface DebugOptions {
   dpr: number;
   textureQuality: "original" | "low" | "full";
   multisampling: number;
   shadowSize: number;
   weather: "original" | WeatherMode;
   hiddenLayers: DebugLayer[];
   hiddenGroups: string[];
   disabledEffects: DebugEffect[];
   hideLoadingInterface?: boolean;
   disablePrebuiltCache?: boolean;
   plainGround: boolean;
   dryWater: boolean;
   hideBorders: boolean;
}
export const createDebugOptions = (): DebugOptions => ({
   dpr: Math.min((typeof window === "undefined" ? 1 : window.devicePixelRatio) || 1, 2), textureQuality: "original", multisampling: 4, shadowSize: 2048,
   weather: "original", hiddenLayers: [], hiddenGroups: [], disabledEffects: [], plainGround: false, dryWater: false, hideBorders: false,
});
export const DebugContext = createContext<DebugOptions | null>(null);
export function useCanvasDebug() {
   const options = useContext(DebugContext);
   const performance = useQuickRenderSettings(state => state.effectsMode === "performance");
   return useMemo(() => performance ? {
      ...(options ?? createDebugOptions()),
      disabledEffects: (Object.keys(DEBUG_EFFECTS) as DebugEffect[]).filter(effect => !["lighting", "rain", "hail", "infrared"].includes(effect)), multisampling: 0,
   } : options, [options, performance]);
}
export const debugEffectEnabled = (debug: DebugOptions | null, effect: DebugEffect) => !debug?.disabledEffects.includes(effect);

/** Apply a render-only weather preset without carrying over the scenario's custom fog. */
export function debugAtmosphere(source: Scenario["atmosphere"], debug: DebugOptions | null) {
   const atmosphere = resolveAtmosphere(source);
   const rendered = debug && debug.weather !== "original"
      ? { ...atmosphere, weather: debug.weather, fog: undefined }
      : atmosphere;
   return debugEffectEnabled(debug, "infrared") ? rendered
      : { ...rendered, infrared: { ...rendered.infrared, mode: "off" as const } };
}

/** Disable every checkbox, including groups currently concealed by their parent layer. */
export function disableAllDebugChecks(options: DebugOptions, groups: string[]): DebugOptions {
   return {
      ...options, hiddenLayers: Object.keys(DEBUG_LAYERS) as DebugLayer[],
      hiddenGroups: [...new Set([...options.hiddenGroups, ...groups, ...VEGETATION_TYPES.map(type => `terrain:${type}`), "river-plants", "pen-litter", "aquatic-wildlife"])],
      disabledEffects: Object.keys(DEBUG_EFFECTS) as DebugEffect[], plainGround: true, dryWater: true, hideBorders: true,
   };
}

export function debugLayer(type: SceneObject["object"]): DebugLayer {
   if (["duck", "chicken", "farmer"].includes(type)) return "entities";
   if (["enclosure", "house", "path-lantern"].includes(type)) return "structures";
   if (["tree", "rock", "flowers", "round-leaf", "long-leaf"].includes(type)) return "environment";
   return "equipment";
}
export const debugGroup = (object: SceneObject) => object.object === "enclosure" ? `enclosure:${object.variant ?? "wall"}` : object.object;
export function debugObjectEnabled(debug: DebugOptions, type: SceneObject["object"], group: string = type) {
   return !debug.hiddenLayers.includes(debugLayer(type)) && !debug.hiddenGroups.includes(group);
}

/** Derive render-only inputs. Never write to the editor database or mutate its objects. */
export function debugScenario(source: Scenario, debug: DebugOptions): Scenario {
   return {
      ...source,
      objects: source.objects.filter(object => debugObjectEnabled(debug, object.object, debugGroup(object))).map(object => ({
         ...object,
         ...(!debugEffectEnabled(debug, "fanEffects") ? { fanLightOpacity: 0, fanDustAmount: 0 } : {}),
         ...(!debugEffectEnabled(debug, "sensorEffects") ? { cameraScan: false, sensorWindLines: false, sensorLedMode: "off" as const } : {}),
      })),
   };
}
