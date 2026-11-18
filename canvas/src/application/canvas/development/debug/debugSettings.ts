import { z } from "zod";
import { DEBUG_EFFECTS, DEBUG_LAYERS, createDebugOptions } from "./debugOptions";
import { WEATHER_MODES } from "../../environment/weather/weatherMode";

export const debugOptionsSchema = z.object({
   dpr: z.number().finite().min(0.5).max(2),
   textureQuality: z.enum(["original", "low", "full"]),
   weather: z.enum(["original", ...WEATHER_MODES]).default("original"),
   multisampling: z.number().int().refine(value => [0, 2, 4, 8].includes(value), "Unsupported MSAA sample count"),
   shadowSize: z.number().int().refine(value => [512, 1024, 2048, 4096].includes(value), "Unsupported shadow map size"),
   hiddenLayers: z.array(z.enum(Object.keys(DEBUG_LAYERS) as [keyof typeof DEBUG_LAYERS, ...Array<keyof typeof DEBUG_LAYERS>])).max(4),
   hiddenGroups: z.array(z.string().min(1).max(120)).max(256),
   disabledEffects: z.array(z.enum(Object.keys(DEBUG_EFFECTS) as [keyof typeof DEBUG_EFFECTS, ...Array<keyof typeof DEBUG_EFFECTS>])).max(Object.keys(DEBUG_EFFECTS).length),
   hideLoadingInterface: z.boolean().optional(),
   disablePrebuiltCache: z.boolean().optional(),
   plainGround: z.boolean(), dryWater: z.boolean(), hideBorders: z.boolean(),
}).strict();
export const debugSettingsSchema = z.object({ version: z.literal(1), defaults: debugOptionsSchema, current: debugOptionsSchema }).strict();
export type DebugSettings = z.infer<typeof debugSettingsSchema>;
export const debugCommandSchema = z.discriminatedUnion("action", [
   z.object({ action: z.literal("current"), options: debugOptionsSchema }).strict(),
   z.object({ action: z.literal("defaults"), options: debugOptionsSchema }).strict(),
   z.object({ action: z.literal("restore") }).strict(),
]);
export type DebugCommand = z.infer<typeof debugCommandSchema>;

export function createDebugSettings(): DebugSettings {
   const options = { ...createDebugOptions(), dpr: 1 };
   return { version: 1, defaults: structuredClone(options), current: structuredClone(options) };
}

/** Each command changes only its own fields; restore never overwrites the saved default. */
export function applyDebugCommand(settings: DebugSettings, command: DebugCommand): DebugSettings {
   if (command.action === "restore") return { ...settings, current: structuredClone(settings.defaults) };
   if (command.action === "defaults") return { ...settings, defaults: structuredClone(command.options), current: structuredClone(command.options) };
   return { ...settings, current: structuredClone(command.options) };
}
