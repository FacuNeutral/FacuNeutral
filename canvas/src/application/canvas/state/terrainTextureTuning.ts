//* @type Store
//* @context Canvas
//* @utility Hue and brightness per terrain group and object type. Shared shader uniforms update live and are remembered in localStorage.

import type { Material, WebGLProgramParametersWithUniforms } from "three";
import { create } from "zustand";
import { DEFAULT_CROP_GRASS_TINT_INFLUENCE } from "../environment/lighting/timeOfDay";

export const TEXTURE_GROUPS = ["grass", "dirt", "stone", "straw", "water"] as const;
export const OBJECT_TEXTURE_GROUPS = ["duck", "chicken", "farmer", "round-leaf", "long-leaf", "rock", "tree", "flowers", "house", "nesting-box", "supply-system", "crop-cover", "enclosure", "cube", "bags-chest", "chicken-cage", "feathers-bag", "rack", "straw-stack", "tools", "fan", "path-lantern", "sensor-01", "sensor-02", "sensor-camera"] as const;
export type ObjectTextureGroup = typeof OBJECT_TEXTURE_GROUPS[number];
const TUNING_GROUPS = [...TEXTURE_GROUPS, ...OBJECT_TEXTURE_GROUPS, "rock-moss", "supply-metal", "enclosure-metal"] as const;
export type TextureGroup = typeof TUNING_GROUPS[number];
/** Resolve the shared appearance controls, separating the two rock variants. */
export function objectTextureGroup(object: ObjectTextureGroup, variant?: string): TextureGroup {
   if (object === "enclosure" && variant?.startsWith("metal-")) return "enclosure-metal";
   return object === "rock" && variant === "moss" ? "rock-moss" : object;
}
export const TEXTURE_GROUP_LABELS: Record<TextureGroup, string> = {
   water: "Agua (lagos, depósito, contenedor y charcos)",
   grass: "Pasto (todas sus variantes)", dirt: "Tierra y cultivos", stone: "Camino de piedras", straw: "Paja del corral",
   duck: "Patos", chicken: "Gallinas y gallos", farmer: "Granjera", "round-leaf": "Plantas de hoja redonda", "long-leaf": "Plantas de hoja larga",
   rock: "Rocas sin musgo", "rock-moss": "Rocas con musgo", tree: "Árboles", flowers: "Flores", house: "Casas", "nesting-box": "Nidos", "supply-system": "Sistemas de suministro",
   "crop-cover": "Cubiertas del huerto", enclosure: "Paredes, cercas y puertas de madera", cube: "Cubo",
   "enclosure-metal": "Rejas y puertas metálicas",
   "supply-metal": "Metal del silo y caño",
   "bags-chest": "Cofre de toallas",
   "chicken-cage": "Cofre cerrado",
   "feathers-bag": "Bolsa de plumas",
   rack: "Estante de almacén",
   "straw-stack": "Pila de paja",
   tools: "Herramientas de granja",
   fan: "Ventilador de granja",
   "path-lantern": "Farolas",
   "sensor-01": "Sensor IoT 01",
   "sensor-02": "Sensor IoT 02",
   "sensor-camera": "Cámaras IoT",
};

export interface TextureTuning {
   /** Hue rotation in degrees, -180 to 180. */
   hue: number;
   /** Brightness multiplier: dark gray at the minimum, light gray at the maximum. */
   brightness: number;
   metalness?: number;
   roughness?: number;
   reflection?: number;
   textureStrength?: number;
   /** Strength of the tree atlas's dark-green brightness lift, from 0 to 3. */
   darkGreenLift?: number;
   nightHue?: number;
   nightBrightness?: number;
   nightDarkGreenLift?: number;
}

export const HUE_RANGE = 180;
export const BRIGHTNESS_RANGE = [0.5, 1.5] as const;
export const DEFAULT_TUNING: TextureTuning = { hue: 0, brightness: 1 };
export const DEFAULT_TREE_TUNING: TextureTuning = { ...DEFAULT_TUNING, darkGreenLift: 1 };
export const DEFAULT_METAL_TUNING: TextureTuning = { ...DEFAULT_TUNING, metalness: 0.95, roughness: 0.19, reflection: 1.8, textureStrength: 0.28 };

const KEY = "poultry-track:terrain-texture-tuning";
export const CORRAL_PAINT_PARTS = ["walls", "roof", "floor"] as const;
export type CorralPaintPart = typeof CORRAL_PAINT_PARTS[number];
export const CORRAL_PAINT_LABELS: Record<CorralPaintPart, string> = { walls: "Paredes y puertas", roof: "Techo", floor: "Piso" };
const PAINT_KEY = "poultry-track:corral-white-paint";
function initialCorralPaint(): Record<CorralPaintPart, boolean> {
   let saved: Record<string, unknown> = {};
   try { saved = JSON.parse(localStorage.getItem(PAINT_KEY) ?? "{}"); } catch { /* Storage unavailable. */ }
   return Object.fromEntries(CORRAL_PAINT_PARTS.map(part => [part, typeof saved?.[part] === "boolean" ? saved[part] : true])) as Record<CorralPaintPart, boolean>;
}
const paintUniforms = Object.fromEntries(Object.entries(initialCorralPaint()).map(([part, enabled]) => [part, { value: enabled ? 1 : 0 }])) as Record<CorralPaintPart, { value: number }>;
const WOOD_GROUPS = new Set<TextureGroup>(["enclosure", "nesting-box", "supply-system", "crop-cover", "bags-chest", "chicken-cage", "rack", "tools"]);

function initial(): Record<TextureGroup, TextureTuning> {
   const result = Object.fromEntries(TUNING_GROUPS.map((group) => [group, { ...DEFAULT_TUNING }])) as Record<TextureGroup, TextureTuning>;
   result["supply-metal"] = { ...DEFAULT_METAL_TUNING };
   result.tree = { ...DEFAULT_TREE_TUNING };
   try {
      const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}");
      for (const group of TUNING_GROUPS) {
         // Preserve the previous shared rock adjustment until moss gets its own saved values.
         const { hue, brightness } = stored[group] ?? (group === "rock-moss" ? stored.rock : undefined) ?? {};
         if (typeof hue === "number") result[group].hue = Math.max(-HUE_RANGE, Math.min(HUE_RANGE, hue));
         if (typeof brightness === "number") result[group].brightness = Math.max(BRIGHTNESS_RANGE[0], Math.min(BRIGHTNESS_RANGE[1], brightness));
         if (group === "tree" && Number.isFinite(stored[group]?.darkGreenLift)) {
            result.tree.darkGreenLift = Math.max(0, Math.min(3, stored[group].darkGreenLift));
         }
         if (group === "tree") for (const [key, min, max] of [["nightHue", -HUE_RANGE, HUE_RANGE], ["nightBrightness", BRIGHTNESS_RANGE[0], BRIGHTNESS_RANGE[1]], ["nightDarkGreenLift", 0, 3]] as const) {
            if (Number.isFinite(stored[group]?.[key])) result.tree[key] = Math.max(min, Math.min(max, stored[group][key]));
         }
         if (group === "supply-metal") for (const key of ["metalness", "roughness", "reflection", "textureStrength"] as const) {
            const value = stored[group]?.[key];
            if (Number.isFinite(value)) result[group][key] = Math.max(0, Math.min(key === "reflection" ? 4 : 1, value));
         }
      }
   } catch { /* storage unavailable or corrupted */ }
   return result;
}

const uniforms = Object.fromEntries(TUNING_GROUPS.map((group) => [group, { hue: { value: 0 }, brightness: { value: 1 } }])) as
   Record<TextureGroup, { hue: { value: number }; brightness: { value: number } }>;
const profileGrassHue = { value: 0 };
const profileGrassHueIntensity = { value: 1 };
const cropGrassTintInfluence = { value: DEFAULT_CROP_GRASS_TINT_INFLUENCE };
const vegetationNightWeight = { value: 0 };

/** Adds the active day profile's hue without changing the saved texture adjustments. */
export function setProfileGrassHue(degrees: number, intensity = 1, cropInfluence = DEFAULT_CROP_GRASS_TINT_INFLUENCE) {
   profileGrassHue.value = degrees * Math.PI / 180;
   profileGrassHueIntensity.value = intensity;
   cropGrassTintInfluence.value = cropInfluence;
}

/** Recolor green details, with independent intensity for vegetation and terrain. */
export function tintGrassDecoration<T extends Material>(material: T, greenOnly = true, vegetation = false, darkenAtNight = false): T {
   const previous = material.onBeforeCompile;
   const previousKey = material.customProgramCacheKey;
   material.onBeforeCompile = (shader, renderer) => {
      previous.call(material, shader, renderer);
      shader.uniforms.decorationGrassHue = profileGrassHue;
      shader.uniforms.decorationGrassIntensity = vegetation ? cropGrassTintInfluence : profileGrassHueIntensity;
      shader.uniforms.vegetationNightWeight = vegetationNightWeight;
      shader.fragmentShader = "uniform float decorationGrassHue;\nuniform float decorationGrassIntensity;\nuniform float vegetationNightWeight;\n" + shader.fragmentShader.replace("#include <roughnessmap_fragment>", `
         {
            vec3 grassOriginal = diffuseColor.rgb;
            float grassMask = ${greenOnly ? "smoothstep(0.95, 1.10, grassOriginal.g / max(grassOriginal.r, 0.001)) * smoothstep(1.10, 1.40, grassOriginal.g / max(grassOriginal.b, 0.001))" : "1.0"};
            float grassCos = cos(decorationGrassHue), grassSin = sin(decorationGrassHue);
            vec3 grassAxis = vec3(0.57735);
            vec3 grassRotated = grassOriginal * grassCos + cross(grassAxis, grassOriginal) * grassSin + grassAxis * dot(grassAxis, grassOriginal) * (1.0 - grassCos);
            diffuseColor.rgb = mix(grassOriginal, clamp(grassRotated, 0.0, 1.0), grassMask * decorationGrassIntensity);
            ${darkenAtNight ? "diffuseColor.rgb *= 1.0 - grassMask * vegetationNightWeight * 0.5;" : ""}
         }
         #include <roughnessmap_fragment>`);
   };
   material.customProgramCacheKey = () => `${previousKey.call(material)}|grass-decoration:${greenOnly}:${darkenAtNight}`;
   return material;
}
const metalUniforms = { metalness: { value: 0.95 }, roughness: { value: 0.19 }, reflection: { value: 1.8 }, textureStrength: { value: 0.28 } };
export const treeFoliageUniforms = { darkGreenLift: { value: 1 } };
let nightWeight = 0;

/** Blend the tree's day and night appearance with the sky's night transition. */
export function setTreeNightWeight(weight: number) {
   nightWeight = Math.max(0, Math.min(1, weight));
   vegetationNightWeight.value = nightWeight;
   sync(useTerrainTextureTuning.getState().tunings);
}

function sync(tunings: Record<TextureGroup, TextureTuning>) {
   const tree = tunings.tree;
   const mix = (day: number, night: number | undefined) => day + ((night ?? day) - day) * nightWeight;
   treeFoliageUniforms.darkGreenLift.value = mix(tree.darkGreenLift ?? 1, tree.nightDarkGreenLift);
   for (const group of TUNING_GROUPS) {
      uniforms[group].hue.value = (group === "tree" ? mix(tree.hue, tree.nightHue) : tunings[group].hue) * Math.PI / 180;
      uniforms[group].brightness.value = group === "tree" ? mix(tree.brightness, tree.nightBrightness) : tunings[group].brightness;
   }
   for (const key of ["metalness", "roughness", "reflection", "textureStrength"] as const) metalUniforms[key].value = tunings["supply-metal"][key] ?? DEFAULT_METAL_TUNING[key]!;
}

interface TextureTuningState {
   corralPaint: Record<CorralPaintPart, boolean>;
   setCorralPaint: (part: CorralPaintPart, enabled: boolean) => void;
   tunings: Record<TextureGroup, TextureTuning>;
   setTuning: (group: TextureGroup, patch: Partial<TextureTuning>) => void;
}

export const useTerrainTextureTuning = create<TextureTuningState>((set, get) => {
   const tunings = initial();
   sync(tunings);
   return {
      corralPaint: initialCorralPaint(),
      setCorralPaint: (part, enabled) => {
         const corralPaint = { ...get().corralPaint, [part]: enabled };
         paintUniforms[part].value = enabled ? 1 : 0;
         set({ corralPaint });
         try { localStorage.setItem(PAINT_KEY, JSON.stringify(corralPaint)); } catch { /* Storage unavailable. */ }
      },
      tunings,
      setTuning: (group, patch) => {
         const next = { ...get().tunings, [group]: { ...get().tunings[group], ...patch } };
         sync(next);
         set({ tunings: next });
         try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
      },
   };
});

const FRAGMENT = `
   {
      float tuneCos = cos(textureHue), tuneSin = sin(textureHue);
      vec3 tuneAxis = vec3(0.57735);
      diffuseColor.rgb = diffuseColor.rgb * tuneCos + cross(tuneAxis, diffuseColor.rgb) * tuneSin + tuneAxis * dot(tuneAxis, diffuseColor.rgb) * (1.0 - tuneCos);
      vec3 tuned = diffuseColor.rgb;
      float profileCos = cos(profileGrassHue), profileSin = sin(profileGrassHue);
      vec3 shifted = tuned * profileCos + cross(tuneAxis, tuned) * profileSin + tuneAxis * dot(tuneAxis, tuned) * (1.0 - profileCos);
      diffuseColor.rgb = clamp(mix(tuned, shifted, profileGrassIntensity), 0.0, 1.0) * textureBrightness;
   }
`;

/** Makes a textured material follow the hue and brightness of its texture group; keeps any shader patch it already had. */
export function tuneTerrainMaterial<T extends Material>(material: T, group: TextureGroup) {
   if (["flowers", "round-leaf", "long-leaf"].includes(group) || (group === "house" && !material.userData.labPreview)) {
      tintGrassDecoration(material, true, true);
   }
   const previous = material.onBeforeCompile;
   const previousKey = material.customProgramCacheKey;
   material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms, renderer) => {
      previous.call(material, shader, renderer);
      if (WOOD_GROUPS.has(group) && (material.userData.woodSurface || ["bags-chest", "chicken-cage", "rack", "tools"].includes(group))) {
         const surface = material.userData.woodSurface;
         // Paint is opt-in on the corral kit, never inherited by other wooden structures.
         const paintPart = group === "enclosure" ? material.userData.corralPaint as CorralPaintPart | undefined : undefined;
         shader.uniforms.corralWhitePaint = paintPart ? paintUniforms[paintPart] : { value: 0 };
         shader.vertexShader = "varying vec3 vTimberPosition;\nvarying vec3 vTimberNormal;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvTimberPosition = position; vTimberNormal = normal;");
         shader.fragmentShader = "varying vec3 vTimberPosition;\nvarying vec3 vTimberNormal;\n" + shader.fragmentShader;
         let mask = "1.0";
         if (surface === "vertex") {
            shader.vertexShader = "attribute float woodMask;\nvarying float vWoodMask;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvWoodMask = woodMask;");
            shader.fragmentShader = "varying float vWoodMask;\n" + shader.fragmentShader;
            mask = "vWoodMask";
         } else if (surface !== "all") {
            // Imported props share an atlas: select brown timber, excluding neutral hardware and yellow straw.
            mask = "smoothstep(1.25, 1.65, diffuseColor.r / max(diffuseColor.g, 0.001)) * smoothstep(1.4, 2.0, diffuseColor.g / max(diffuseColor.b, 0.001))";
         }
         shader.fragmentShader = "uniform float corralWhitePaint;\n" + shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
            float woodTone = clamp(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) / 0.25, 0.40, 1.40);
            vec3 timberNormal = abs(vTimberNormal);
            vec2 timberUV = timberNormal.y > 0.5 ? vTimberPosition.zx : (timberNormal.x > 0.5 ? vTimberPosition.zy : vTimberPosition.xy);
            float timberFlow = timberUV.x + sin(timberUV.y * 2.5 + timberUV.x * 3.0) * 0.018;
            float timberStroke = sin(timberFlow * 95.0);
            float timberGrain = 1.0 - pow(max(0.0, timberStroke), 12.0) * 0.14 + sin(timberFlow * 215.0) * 0.018;
            vec3 warmTimber = vec3(0.5972, 0.1620, 0.0232) * woodTone * timberGrain;
            vec3 whiteTimber = vec3(0.88, 0.87, 0.82) * clamp(pow(woodTone, 0.18), 0.80, 1.05) * timberGrain;
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(warmTimber, whiteTimber, corralWhitePaint), ${mask});
         `);
      }
      shader.uniforms.textureHue = uniforms[group].hue;
      shader.uniforms.profileGrassHue = group === "grass" ? profileGrassHue : { value: 0 };
      shader.uniforms.profileGrassIntensity = group === "grass" ? profileGrassHueIntensity : { value: 0 };
      shader.uniforms.textureBrightness = uniforms[group].brightness;
      if (group === "supply-metal") {
         shader.uniforms.metalFinish = metalUniforms.metalness;
         shader.uniforms.metalRoughness = metalUniforms.roughness;
         shader.uniforms.metalTextureStrength = metalUniforms.textureStrength;
         shader.uniforms.metalReflection = metalUniforms.reflection;
         shader.fragmentShader = "uniform float metalFinish;\nuniform float metalRoughness;\nuniform float metalTextureStrength;\nuniform float metalReflection;\n" + shader.fragmentShader
            .replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb = mix(vec3(0.72, 0.76, 0.82), diffuseColor.rgb, metalTextureStrength);")
            .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = metalFinish;")
            .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = metalRoughness;")
            .replace("#include <lights_fragment_maps>", "#include <lights_fragment_maps>\nradiance *= metalReflection;\niblIrradiance *= metalReflection;\n#ifdef USE_CLEARCOAT\nclearcoatRadiance *= metalReflection;\n#endif");
      }
      shader.fragmentShader = "uniform float textureHue;\nuniform float profileGrassHue;\nuniform float profileGrassIntensity;\nuniform float textureBrightness;\n" + shader.fragmentShader.replace("#include <roughnessmap_fragment>", `${FRAGMENT}#include <roughnessmap_fragment>`);
   };
   material.customProgramCacheKey = () => `${previousKey.call(material)}|texture-tuning-profile-hue|${group}|wood:${material.userData.woodSurface ?? "atlas"}|paint:${material.userData.corralPaint ?? "none"}`;
   return material;
}
