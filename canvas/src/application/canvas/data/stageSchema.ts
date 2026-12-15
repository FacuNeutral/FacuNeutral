import { z } from "zod";
import { CONTROL_IDS, controlProfileSchema, type ControlProfile } from "./scenarioControls";
import { animationSchema } from "./scenarioSchema";

export const entityProfileSchema = z.object({
   name: z.string().min(1).max(100),
   mode: z.enum(["bird", "sleep", "stationary", "equipment"]),
   speed: z.number().min(0).max(3),
   radius: z.number().min(.1).max(2),
   separation: z.number().min(.3).max(5),
   idleSeconds: z.tuple([z.number().min(.5).max(30), z.number().min(.5).max(30)]),
   walkSeconds: z.tuple([z.number().min(.5).max(30), z.number().min(.5).max(30)]),
   peckCount: z.tuple([z.number().int().min(1).max(3), z.number().int().min(1).max(3)]),
   rareInterval: z.number().min(20).max(300),
   rareChance: z.number().min(0).max(1),
   socialInterval: z.number().min(20).max(300),
   animation: animationSchema,
}).refine(p => p.idleSeconds[0] <= p.idleSeconds[1] && p.walkSeconds[0] <= p.walkSeconds[1] && p.peckCount[0] <= p.peckCount[1], "Invalid range");
export const entityProfilesSchema = z.object({ version: z.literal(1), profiles: z.record(z.string(), entityProfileSchema), assignments: z.record(z.string(), z.string()) })
   .refine(db => Object.values(db.assignments).every(id => !!db.profiles[id]), "Unknown profile assignment");
export type EntityProfile = z.infer<typeof entityProfileSchema>;
export type EntityProfiles = z.infer<typeof entityProfilesSchema>;
/** Zod defaults belong to complete scenario profiles, never to inherited stage patches. */
export const controlOverridesSchema = z.record(z.string(), z.unknown()).transform((input, ctx) => {
   const result = controlProfileSchema.partial().safeParse(input);
   if (!result.success) { ctx.addIssue({ code: "custom", message: result.error.message }); return z.NEVER; }
   return Object.fromEntries(Object.keys(input).filter(key => key in controlProfileSchema.shape).map(key => [key, result.data[key]])) as Partial<ControlProfile>;
});
export const stageEventSchema = z.discriminatedUnion("kind", [
   z.object({ kind: z.literal("environment"), at: z.number().min(0).max(3600), values: controlOverridesSchema }),
   z.object({ kind: z.literal("entity"), at: z.number().min(0).max(3600), target: z.string().min(1).max(120),
      profile: z.string().optional(), animation: animationSchema.optional(),
      position: z.tuple([z.number().min(-100).max(100), z.number().min(-10).max(30), z.number().min(-100).max(100)]).optional() }),
]);
export const stageSchema = z.object({
   id: z.string().min(1), name: z.string().min(1).max(100), scene: z.boolean(),
   duration: z.number().min(0).max(3600).default(0), loop: z.boolean().default(false),
   overrides: controlOverridesSchema, events: z.array(stageEventSchema).max(200),
   birdIds: z.array(z.string().min(1)).optional(),
   airQualityShot: z.enum(["garden-to-corral", "corral"]).optional(),
   ventilation: z.object({
      ammoniaPpm: z.number().min(0).max(1000), activationPpm: z.number().positive().max(1000),
      automaticAfterSeconds: z.number().min(0).max(3600),
   }).optional(),
   entityRoutine: z.enum(["search", "scan", "rescue", "sleep"]).optional(),
   supplyRoutine: z.enum(["empty", "refill", "corn", "water"]).optional(),
   stormRoutine: z.enum(["scout", "herd", "shelter"]).optional(),
   farmerRoutine: z.object({ kind: z.literal("open-corral"), herdingSeconds: z.number().min(0).max(30), speed: z.number().min(.1).max(5) }).optional(),
   birdRoutine: z.object({
      kind: z.literal("wake-and-disperse"), sleepSeconds: z.number().min(0).max(60),
      departureSpacing: z.number().min(.5).max(10),
      gardenPoints: z.record(z.string(), z.tuple([z.number().min(-100).max(100), z.number().min(-100).max(100)])),
   }).optional(),
}).refine(stage => stage.duration === 0 || stage.events.every(event => event.at < stage.duration), "Events must occur before stage end");
export const stagesSchema = z.object({ version: z.literal(1), scenarios: z.record(z.enum(CONTROL_IDS), z.array(stageSchema).min(1).max(20)) })
   .refine(db => Object.values(db.scenarios).every(stages => new Set(stages.map(s => s.id)).size === stages.length), "Duplicate stage IDs");
export type Stage = z.infer<typeof stageSchema>;
export type StagesDatabase = z.infer<typeof stagesSchema>;

/** Include automation deadlines even when a stage has no entity event at that time. */
export function stageBoundary(stage: Stage | undefined, elapsed: number) {
   const automaticAt = stage?.ventilation?.automaticAfterSeconds;
   return Math.max(0, ...(stage?.events.filter(event => event.at <= elapsed).map(event => event.at) ?? []),
      automaticAt !== undefined && automaticAt <= elapsed ? automaticAt : 0);
}

/** Missing properties inherit live scenario settings, including explicit false and zero overrides. */
export function stageControls(base: ControlProfile, stage?: Stage, elapsed = 0): ControlProfile {
   if (stage && !stage.scene) return base;
   const result = { ...base, ...stage?.overrides };
   if (stage?.scene) for (const event of [...stage.events].sort((a, b) => a.at - b.at)) {
      if (event.at <= elapsed && event.kind === "environment") Object.assign(result, event.values);
   }
   return result;
}

const secondsPerStoryMinute = 60;
export const elapsedStoryMinutes = (elapsed: number) => Math.floor(elapsed / secondsPerStoryMinute);

export function stageStartMinutes(base: ControlProfile, stages: Stage[], fallbackHour: number) {
   const starts: number[] = [];
   let previousHour: number | undefined;
   for (const stage of stages) {
      const hour = stageControls(base, stage).hour ?? fallbackHour;
      const minute = Math.round(hour * 60);
      const previousStart: number | undefined = starts[starts.length - 1];
      starts.push(previousStart === undefined ? minute : hour === previousHour ? previousStart + 5
         : minute + Math.max(0, Math.ceil((previousStart + 1 - minute) / 1440)) * 1440);
      previousHour = hour;
   }
   return starts;
}

export function stageClockMinute(starts: number[], index: number, elapsedMinutes: number, fallbackHour: number) {
   const start = starts[index] ?? Math.round(fallbackHour * 60);
   // The next weather stage begins when the story advances.
   const end = starts[index + 1];
   return Math.min(start + elapsedMinutes, end === undefined ? Infinity : end - 1);
}
