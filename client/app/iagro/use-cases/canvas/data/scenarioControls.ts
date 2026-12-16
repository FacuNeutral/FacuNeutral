import { z } from "zod";
import type { Scenario } from "./scenarioSchema";
import { resolveAtmosphere } from "../environment/atmosphere";

export const CONTROL_IDS = ["general", "storm", "entities", "supplies", "system", "air-quality"] as const;
export type ControlId = typeof CONTROL_IDS[number];
export const controlProfileSchema = z.object({
   hour: z.number().min(0).max(23.75),
   hourTransitionSeconds: z.number().min(0).max(10).default(1),
   celestialBodies: z.boolean().default(true),
   celestialOpacity: z.number().min(0).max(1).default(0.8),
   weather: z.enum(["clear", "overcast", "drizzle", "rainy", "hail", "hailstorm"]),
   windMode: z.enum(["off", "windy", "gale"]),
   fog: z.number().min(0).max(1),
   infrared: z.enum(["off", "scanning", "result"]),
   scanSpeed: z.number().min(0.25).max(4),
   scanDuration: z.number().min(0.5).max(20),
   cameraMotion: z.boolean(),
   screenReflection: z.number().min(0).max(1).default(0.25),
   portraitCharacter: z.string().regex(/^[a-z0-9-]+$/).max(80).default("farmer"),
   portraitAnimation: z.string().regex(/^[a-z0-9-]+$/).max(80).default("cycle"),
   portraitEvent: z.enum(["none", "rain", "hail", "wind", "wind-soft", "straw", "feathers"]).default("none"),
   portraitTint: z.enum(["auto", "day", "morning", "evening", "night", "cloudy"]).default("auto"),
   portraitTintIntensity: z.number().min(0).max(1).default(0.35),
   portraitTintColors: z.object({
      morning: z.string().regex(/^#[0-9a-fA-F]{6}$/), evening: z.string().regex(/^#[0-9a-fA-F]{6}$/),
      night: z.string().regex(/^#[0-9a-fA-F]{6}$/), cloudy: z.string().regex(/^#[0-9a-fA-F]{6}$/),
   }).optional(),
});
export const controlsDatabaseSchema = z.object({
   version: z.literal(1),
   selected: z.enum(CONTROL_IDS),
   profiles: z.object({ general: controlProfileSchema, storm: controlProfileSchema,
      entities: controlProfileSchema, supplies: controlProfileSchema, system: controlProfileSchema,
      // This schema is also loaded by Vite config; never import the writable database here.
      "air-quality": controlProfileSchema.default(() => controlProfileSchema.parse({
         hour: 12, weather: "clear", windMode: "off", fog: 0, infrared: "off",
         scanSpeed: 1, scanDuration: 4, cameraMotion: true,
         portraitCharacter: "sensor-man", portraitTint: "day", portraitTintIntensity: 0.1,
      })) }),
});
export type ControlProfile = z.infer<typeof controlProfileSchema>;
export type ControlsDatabase = z.infer<typeof controlsDatabaseSchema>;

/** Runtime adapter shared by the development preview and production event flow. */
export function applyScenarioControls(scene: Scenario, database: ControlsDatabase, event: ControlId = "general"): Scenario {
   const profile = database.profiles[event];
   const atmosphere = resolveAtmosphere(scene.atmosphere);
   return { ...scene, hour: profile.hour,
      atmosphere: { ...atmosphere, weather: profile.weather, windMode: profile.windMode, fog: profile.fog,
         infrared: { ...atmosphere.infrared, mode: profile.infrared, scanSpeed: profile.scanSpeed, scanDuration: profile.scanDuration } },
      objects: scene.objects.map(object => object.object === "sensor-camera"
         ? { ...object, cameraMotion: profile.cameraMotion } : object),
   };
}
