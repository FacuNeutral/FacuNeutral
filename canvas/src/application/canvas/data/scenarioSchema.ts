import { z } from "zod";

export const SCENARIO_IDS = ["main-1", "main-2", "main-3", "main-4", "testing"] as const;
export const animationSchema = z.enum(["idle", "walk", "peck", "sleep", "flap", "crow", "wait", "run", "shoo", "build", "long-jump", "jump", "static", "strong-wind", "manual", "fill", "drain", "cycle"]);
export const objectDefaultsSchema = z.object({ size: z.number().min(0.25).max(3), animation: animationSchema,
   sizeBase: z.number().min(0.25).max(3).optional(),
   secondary: z.array(z.enum(["blink", "mouth"])).optional(), windIntensity: z.number().min(1).max(4).optional() });
export const objectSchema = z.object({
   id: z.string().min(1).max(120),
   object: z.enum(["chicken", "farmer", "round-leaf", "long-leaf", "rock", "tree", "flowers", "house", "nesting-box", "supply-system", "enclosure", "cube"]),
   variant: z.enum(["wall", "wall-window", "wall-corner", "fence", "fence-corner", "gate", "double-gate", "plain", "moss", "apple", "peach", "white-slate", "brick-terracotta", "soil", "straw", "eggs", "water", "corn", "brown", "white", "rooster"]).optional(),
   position: z.tuple([z.number().finite().min(-100).max(100), z.number().finite().min(-10).max(30), z.number().finite().min(-100).max(100)]).transform((p) => p as [number, number, number]),
   rotation: z.union([z.literal(0), z.literal(45), z.literal(90), z.literal(135), z.literal(180), z.literal(225), z.literal(270), z.literal(315)]),
   animation: animationSchema.optional(), secondary: z.array(z.enum(["blink", "mouth"])).optional(), windIntensity: z.number().min(1).max(4).optional(),
   size: z.number().min(0.25).max(3), free: z.boolean(), open: z.boolean().optional(),
}).superRefine((object, ctx) => {
   if ((object.object === "enclosure" || object.object === "house") && object.rotation % 90 !== 0) {
      ctx.addIssue({ code: "custom", path: ["rotation"], message: "Structures require quarter turns" });
   }
});
export const scenarioSchema = z.object({ id: z.enum(SCENARIO_IDS), name: z.string().min(1).max(100),
   hour: z.number().min(0).max(24), ground: z.enum(["context", "grass", "dirt", "stone", "soil"]),
   relief: z.enum(["flat", "mountains", "ridges"]).optional(), seed: z.number().int().min(1).max(99999).optional(),
   gap: z.number().min(0).max(0.085).optional(), stones: z.number().min(0).max(1).optional(),
   terrainCells: z.record(z.string().regex(/^-?\d+,-?\d+$/), z.object({ type: z.enum(["grass", "dirt", "stone", "soil"]).optional(), height: z.number().min(0).max(20).optional() })).optional(),
   lighting: z.object({ ambient: z.number().min(0).max(4), sun: z.number().min(0).max(4), color: z.string().regex(/^#[0-9a-fA-F]{6}$/), shadows: z.boolean() }).optional(),
   defaults: z.record(z.string(), objectDefaultsSchema).optional(),
   tiles: z.number().int().min(4).max(40), objects: z.array(objectSchema).max(1000),
}).superRefine((scene, ctx) => {
   if (new Set(scene.objects.map((o) => o.id)).size !== scene.objects.length) ctx.addIssue({ code: "custom", message: "Duplicate object IDs" });
});
export const databaseSchema = z.object({ version: z.literal(1), scenarios: z.array(scenarioSchema).length(5) }).superRefine((db, ctx) => {
   if (!SCENARIO_IDS.every((id) => db.scenarios.filter((s) => s.id === id).length === 1)) ctx.addIssue({ code: "custom", message: "Exactly five scenarios are required" });
});
export type SceneObject = z.infer<typeof objectSchema>;
export type Scenario = z.infer<typeof scenarioSchema>;
export type ScenarioDatabase = z.infer<typeof databaseSchema>;
