import { z } from "zod";
import type { SceneObject } from "../data/scenarioSchema";

export const LOADING_STAGES = ["terrain", "structures", "equipment", "environment", "entities", "atmosphere"] as const;
export const SCENE_LOADING_LABEL = "Cargando escena...";
export type LoadingStage = typeof LOADING_STAGES[number];
export const LOADING_LABELS: Record<LoadingStage, string> = {
   terrain: "Terreno", structures: "Estructuras", equipment: "Equipamiento", environment: "Entorno", entities: "Entidades", atmosphere: "Atmósfera",
};
export const loadingSettingsSchema = z.object({
   enabled: z.boolean().default(true),
   showScreen: z.boolean().default(true),
   points: z.boolean().default(true),
   color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#a855f7"),
   secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#15b981"),
   platformTile: z.enum(["grass", "dirt", "stone", "soil", "straw"]).default("grass"),
   ambientLightColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#b0a4ff"),
   keyLightColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#b9acff"),
   fillLightColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#7198ff"),
   rimLightColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#f0b9ff"),
   cardOpacity: z.number().min(0).max(1).default(0.72),
   backgroundOpacity: z.number().min(0).max(1).default(0.6),
   cardGridSize: z.number().int().min(16).max(1000).default(250),
   cardGridLineWidth: z.number().min(0.5).max(10).default(1),
   cardGridColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#555555"),
   diamondColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#e6e6e6"),
   maxPoints: z.number().int().min(0).max(10000).default(1200),
   pointSize: z.number().min(1).max(5).default(2),
   revealSeconds: z.number().min(0).max(5).default(2),
   targetSeconds: z.number().min(0).max(30).default(10),
   stages: z.object({ terrain: z.boolean().default(true), structures: z.boolean().default(true), equipment: z.boolean().default(true),
      environment: z.boolean().default(true), entities: z.boolean().default(true), atmosphere: z.boolean().default(true) }).default(() => ({
      terrain: true, structures: true, equipment: true, environment: true, entities: true, atmosphere: true,
   })),
});
export type LoadingSettings = z.infer<typeof loadingSettingsSchema>;
export const DEFAULT_LOADING = loadingSettingsSchema.parse({});

export function loadingStageFor(object: SceneObject): LoadingStage {
   if (["chicken", "duck", "farmer"].includes(object.object)) return "entities";
   if (["enclosure", "house", "path-lantern"].includes(object.object)) return "structures";
   if (["supply-system", "crop-cover", "nesting-box", "fan"].includes(object.object)) return "equipment";
   return "environment";
}

/** Preserve instancing by batching static variants together; mount animated clones four at a time. */
export function loadingObjectBatches(objects: SceneObject[]) {
   const batches: { id: string; stage: LoadingStage; objects: SceneObject[] }[] = [];
   for (const stage of LOADING_STAGES) {
      const variants = new Map<string, SceneObject[]>();
      for (const object of objects) if (loadingStageFor(object) === stage) {
         const key = `${object.object}:${object.variant ?? "default"}`;
         const list = variants.get(key) ?? []; list.push(object); variants.set(key, list);
      }
      for (const [key, list] of variants) {
         const size = stage === "entities" || key.startsWith("tree:apple") ? 4 : list.length;
         for (let i = 0; i < list.length; i += size) batches.push({ id: `${stage}:${key}:${i}`, stage, objects: list.slice(i, i + size) });
      }
   }
   return batches;
}

export function loadingProgress(completed: number, total: number, preparation = 0) {
   return Math.min(completed === total ? 100 : 99, Math.floor(100 * (completed + Math.max(0, Math.min(0.95, preparation))) / Math.max(1, total)));
}
