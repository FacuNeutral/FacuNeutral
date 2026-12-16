import { z } from "zod";
import { VEGETATION_TYPES } from "../shared/terrainVegetation";
import { materializePathLanterns } from "../scene/config/pathLanterns";
import { loadingSettingsSchema } from "../core/loadingPolicy";

export const SCENARIO_IDS = ["main-1", "main-3", "main-4", "testing"] as const;
export const animationSchema = z.enum(["off", "low", "high", "idle", "walk", "peck", "sleep", "flap", "crow", "relax", "herding", "wave", "carry", "carry-walk", "hold-chicken", "hold-chicken-walk", "pour-corn", "press-water", "tablet", "tablet-standing", "tablet-walk", "computer", "static", "strong-wind", "Gentle Breeze", "Strong Gusts", "manual", "fill", "drain", "cycle", "rolled", "covered", "roll", "cover", "breeze", "wind", "gusts"]).catch("idle");
export const objectDefaultsSchema = z.object({ size: z.number().min(0.25).max(3), animation: animationSchema,
   sizeBase: z.number().min(0.25).max(3).optional(),
   cameraScanAngle: z.number().min(10).max(90).optional(), cameraScanThickness: z.number().min(.002).max(.03).optional(),
   lightIntensity: z.number().min(0).max(4).optional(),
   windIntensity: z.number().min(1).max(4).optional() });
export const ENVIRONMENTAL_PROP_TYPES = ["bags-chest", "chicken-cage", "feathers-bag", "rack", "straw-stack", "tools", "fan"] as const;
export type EnvironmentalPropType = typeof ENVIRONMENTAL_PROP_TYPES[number];

export const objectSchema = z.object({
   id: z.string().min(1).max(120),
   object: z.enum(["duck", "chicken", "farmer", "round-leaf", "long-leaf", "rock", "tree", "flowers", "house", "nesting-box", "supply-system", "crop-cover", "enclosure", "cube", "path-lantern", "sensor-01", "sensor-02", "sensor-camera", ...ENVIRONMENTAL_PROP_TYPES]),
   variant: z.enum(["wall", "wall-window", "wall-fan", "wall-corner", "fence", "fence-corner", "gate", "double-gate", "metal-fence", "metal-gate", "wall-brick-broken", "plain", "moss", "apple", "peach", "white-slate", "brick-terracotta", "soil", "straw", "eggs", "water", "corn", "brown", "white", "black", "rooster", "bed", "garden", "tools-01", "tools-02"]).optional(),
   position: z.tuple([z.number().finite().min(-100).max(100), z.number().finite().min(-10).max(30), z.number().finite().min(-100).max(100)]).transform((p) => p as [number, number, number]),
   rotation: z.union([z.literal(0), z.literal(45), z.literal(90), z.literal(135), z.literal(180), z.literal(225), z.literal(270), z.literal(315)]),
   animation: animationSchema.optional(), windIntensity: z.number().min(1).max(4).optional(),
   lightIntensity: z.number().min(0).max(4).optional(),
   rollerLift: z.number().min(0).max(1.5).optional(), edgeLift: z.number().min(0).max(1.5).optional(),
   cameraMotion: z.boolean().optional(), cameraScan: z.boolean().optional(),
   cameraScanColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
   cameraScanAngle: z.number().min(10).max(90).optional(), cameraScanThickness: z.number().min(.002).max(.03).optional(),
   sensorLedMode: z.enum(["steady", "data", "blink", "off"]).optional(), sensorWindLines: z.boolean().optional(),
   fanLightOpacity: z.number().min(0).max(1).optional(), fanDustAmount: z.number().min(0).max(1).optional(),
   surface: z.object({ roughness: z.number().min(0).max(5).optional(), reflection: z.number().min(0).max(6).optional() }).optional(),
   size: z.number().min(0.25).max(3), free: z.boolean(), open: z.boolean().optional(),
}).superRefine((object, ctx) => {
   if ((object.object === "enclosure" || object.object === "house") && object.rotation % 90 !== 0) {
      ctx.addIssue({ code: "custom", path: ["rotation"], message: "Structures require quarter turns" });
   }
});
export const terrainCellSchema = z.object({
   /** An explicit false leaves this perimeter tile free of large border rocks. */
   perimeterRocks: z.boolean().optional(),
   textureVariant: z.number().int().min(0).max(31).optional(),
   vegetation: z.enum(VEGETATION_TYPES).optional(), growth: z.number().int().min(0).max(3).optional(),
   overgrown: z.boolean().optional(),
   type: z.enum(["grass", "dirt", "stone", "soil", "straw"]).optional(), height: z.number().finite().min(-20).max(20).optional(),
   present: z.boolean().optional(), surface: z.array(z.number().finite().min(-20).max(20)).length(25).optional(),
   path: z.array(z.number().min(0).max(1)).length(25).optional(), waterLevel: z.number().finite().min(-20).max(20).optional(),
   waterPopulation: z.enum(["empty", "frog", "fish"]).optional(),
   profile: z.enum(["flat", "bank", "river", "terrace", "slope", "border"]).optional(),
   variant: z.number().int().min(0).max(3).optional(), orientation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).optional(),
});
export type TerrainCell = z.infer<typeof terrainCellSchema>;
/** Post-processing shaders and wind-blown particles; every value in [0, 1]. */
export const atmosphereSchema = z.object({
   infrared: z.object({
      mode: z.enum(["off", "scanning", "result"]),
      scanSpeed: z.number().min(0.25).max(4).optional(),
      scanDuration: z.number().min(0.5).max(20).optional(),
      sepiaColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
      bodyColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
      bandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
      glowColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
      markerColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
      laserColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
   }).optional(),
   /** Legacy switch; explicit infrared.mode always takes precedence. */
   infraredVision: z.boolean().optional(),
   effects: z.object({ enabled: z.boolean(), intensity: z.number().min(0).max(1),
      aoIntensity: z.number().min(0).max(3.2).optional(),
      grain: z.number().min(0).max(1).optional(),
      smoothing: z.number().min(0).max(1).optional(),
   }),
   groundDust: z.number().min(0).max(1).optional(),
   particles: z.object({ enabled: z.boolean(), amount: z.number().min(0).max(1), wind: z.number().min(0).max(1) }),
   /** Windy weather applied on top of everything else; absent means off. */
   windMode: z.enum(["off", "windy", "gale"]).optional(),
    /** Sky weather; absent means clear. */
    weather: z.enum(["clear", "overcast", "drizzle", "rainy", "hail", "hailstorm"]).optional(),
    /** Fog opacity override in [0, 1]; absent uses the weather preset. */
    fog: z.number().min(0).max(1).optional(),
});
export type AtmosphereSettings = z.infer<typeof atmosphereSchema>;
/** Rain puddle in world units; shown only while it rains. */
export const puddleSchema = z.object({ x: z.number().finite().min(-100).max(100), z: z.number().finite().min(-100).max(100), radius: z.number().min(0.1).max(1.5) });
export type Puddle = z.infer<typeof puddleSchema>;
export const pathStonesSchema = z.object({
   density: z.number().min(0).max(1), clusterChance: z.number().min(0).max(1),
   plantChance: z.number().min(0).max(1),
});
export type PathStoneSettings = z.infer<typeof pathStonesSchema>;
export const DEFAULT_PATH_STONES: PathStoneSettings = { density: 0.65, clusterChance: 0.45, plantChance: 0.7 };
export const optimizationSchema = z.object({
   mode: z.enum(["default", "full-view", "optimized", "full-zoom"]).default("default"),
   lineColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#a855f7"),
   lineWidth: z.number().min(1).max(6).default(2.5),
   protectedBounds: z.object({ minX: z.number().int(), maxX: z.number().int(), minZ: z.number().int(), maxZ: z.number().int() }).optional(),
}).refine(value => !value.protectedBounds ||
   (value.protectedBounds.minX <= value.protectedBounds.maxX && value.protectedBounds.minZ <= value.protectedBounds.maxZ), "Invalid protected bounds");
export type OptimizationSettings = z.infer<typeof optimizationSchema>;
const lightingProfileSchema = z.object({
   grassHue: z.number().min(-180).max(180).optional(),
   grassHueIntensity: z.number().min(0).max(1).optional(),
   cropGrassTintInfluence: z.number().min(0).max(1).optional(),
   hour: z.number().min(0).max(23.75), ambient: z.number().min(0).max(4), sun: z.number().min(0).max(4),
   color: z.string().regex(/^#[0-9a-fA-F]{6}$/), lanternIntensity: z.number().min(0).max(4),
});
const lightingProfilesSchema = z.object({ morning: lightingProfileSchema, day: lightingProfileSchema,
   sunset: lightingProfileSchema, night: lightingProfileSchema }).refine(
   profiles => new Set(Object.values(profiles).map(profile => profile.hour)).size === 4,
   "Lighting profiles must have distinct hours",
);
export const scenarioSchema = z.object({ id: z.enum(SCENARIO_IDS), name: z.string().min(1).max(100),
   optimization: optimizationSchema.optional(),
   loading: loadingSettingsSchema.optional(),
   hour: z.number().min(0).max(24), ground: z.enum(["context", "grass", "dirt", "stone", "soil", "straw"]),
   relief: z.enum(["flat", "mountains", "ridges"]).optional(), seed: z.number().int().min(1).max(99999).optional(),
   gap: z.number().min(0).max(0.085).optional(), stones: z.number().min(0).max(1).optional(),
   pathStones: pathStonesSchema.optional(),
   undulation: z.object({ enabled: z.boolean(), intensity: z.number().min(0).max(1), seed: z.number().int().min(1).max(99999) }).optional(),
      baseBgOffset: z.number().min(-5).max(2).optional(), baseBgThickness: z.number().min(0.05).max(5).optional(),
      terrainStyle: z.enum(["classic", "illustrated", "riverbank"]).optional(),
   stoneBorder: z.boolean().optional(),
   /** Explicit fence-post lamps; absent preserves the original path arrangement. */
   lanterns: z.array(z.object({ fenceId: z.string().min(1).max(120), end: z.union([z.literal(-1), z.literal(1)]) })).max(2000).optional(),
   /** Static pen floor litter; an absent mask fills the pen, an empty mask generates nothing. */
   penLitter: z.object({ straw: z.number().min(0).max(1), feathers: z.number().min(0).max(1),
      zones: z.record(z.string().regex(/^-?\d+,-?\d+$/), z.boolean()).optional() }).optional(),
   bounds: z.object({ minX: z.number().int(), maxX: z.number().int(), minZ: z.number().int(), maxZ: z.number().int() }).optional(),
   terrainCells: z.record(z.string().regex(/^-?\d+,-?\d+$/), terrainCellSchema).optional(),
   lighting: z.object({ ambient: z.number().min(0).max(4), sun: z.number().min(0).max(4), color: z.string().regex(/^#[0-9a-fA-F]{6}$/), shadows: z.boolean(), lanternIntensity: z.number().min(0).max(4).optional(), profiles: lightingProfilesSchema.optional() }).optional(),
   atmosphere: atmosphereSchema.optional(),
   /** Hand-edited puddles; absent means automatic placement. */
   puddles: z.array(puddleSchema).max(200).optional(),
   /** Hand-painted hail zones by tile key: allow (violet) or block (red); absent means hail falls everywhere except enclosures. */
   hailZones: z.record(z.string().regex(/^-?\d+,-?\d+$/), z.enum(["allow", "block"])).optional(),
   defaults: z.record(z.string(), objectDefaultsSchema).optional(),
   tiles: z.number().int().min(4).max(40), objects: z.array(objectSchema).max(1000),
}).superRefine((scene, ctx) => {
   if (new Set(scene.objects.map((o) => o.id)).size !== scene.objects.length) ctx.addIssue({ code: "custom", message: "Duplicate object IDs" });
});
const activeDatabaseSchema = z.object({ version: z.literal(1), scenarios: z.array(scenarioSchema).length(SCENARIO_IDS.length) }).superRefine((db, ctx) => {
   if (!SCENARIO_IDS.every((id) => db.scenarios.filter((s) => s.id === id).length === 1)) ctx.addIssue({ code: "custom", message: "Exactly the four active scenarios are required" });
});
/** Older backups remain restorable without bringing back the removed map. */
export const databaseSchema = z.preprocess((value) => {
   if (!value || typeof value !== "object" || !("scenarios" in value) || !Array.isArray(value.scenarios)) return value;
   if (value.scenarios.length !== 5 || !value.scenarios.some(scene => scene?.id === "main-2")) return value;
   return { ...value, scenarios: value.scenarios.filter(scene => scene?.id !== "main-2") };
}, activeDatabaseSchema).transform(db => ({ ...db, scenarios: db.scenarios.map(materializePathLanterns) }));
export type SceneObject = z.infer<typeof objectSchema>;
export type Scenario = z.infer<typeof scenarioSchema>;
export type ScenarioDatabase = z.infer<typeof databaseSchema>;


