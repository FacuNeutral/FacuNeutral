//* @type Config
//* @context Canvas
//* @utility Test plans of the model lab for each testing mode (light, normal, exhaustive): which views, view modes, lighting states and animations get a snapshot.

import type { TestMode, ViewMode } from "../../state/canvasTestSettings";
import type { LabViewId } from "./labCatalog";

export type LabLighting = "day" | "evening" | "rainy";

export const LAB_LIGHTING: Record<LabLighting, { label: string; hour: number; rain: boolean }> = {
   day: { label: "Día", hour: 12, rain: false },
   evening: { label: "Tarde", hour: 18, rain: false },
   rainy: { label: "Lluvioso", hour: 12, rain: true },
};

export interface LabTestStep {
   id: string;
   group: string;
   subgroup: string;
   label: string;
   view: LabViewId;
   viewMode: ViewMode;
   lighting: LabLighting;
   effects: boolean;
   animation?: string;
}

const VIEW_LABELS: Record<LabViewId, string> = { top: "Arriba", front: "Frente", back: "Atrás", left: "Izquierda", right: "Derecha", bottom: "Abajo", iso: "Iso" };
const ALL_VIEWS: LabViewId[] = ["front", "right", "back", "left", "top", "bottom", "iso"];
/** Weather and shader effects are checked from one angle only. */
const EFFECT_VIEWS: LabViewId[] = ["iso"];
/** Skeleton shots exist only inside animation tests: static models (walls, props) never get them. Animations are checked from the front and the right, textured and as a skeleton. */
const ANIMATION_SHOTS: { view: LabViewId; viewMode: ViewMode }[] = [
   { view: "front", viewMode: "textured" }, { view: "right", viewMode: "textured" },
   { view: "front", viewMode: "skeleton" }, { view: "right", viewMode: "skeleton" },
];

const slug = (value: string) => value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function step(group: string, subgroup: string, view: LabViewId, viewMode: ViewMode, lighting: LabLighting, options: { effects?: boolean; animation?: string; label?: string } = {}): LabTestStep {
   const { effects = false, animation, label = VIEW_LABELS[view] } = options;
   const id = [slug(group), slug(subgroup), view, animation ? viewMode : ""].filter(Boolean).join("__");
   return { id, group, subgroup, label, view, viewMode, lighting, effects, animation };
}

/** `animations` are the animations to test; light mode ignores them and the other modes only test what the caller lists. */
export function buildLabPlan(mode: Exclude<TestMode, "off">, animations: { id: string; label: string }[] = []): LabTestStep[] {
   if (mode === "light") return [step("Render", "Sin shaders", "front", "textured", "day")];

   const uv = (views: LabViewId[]) => views.map((view) => step("Texturas", "Modelo UV", view, "uv", "day"));
   const lit = (views: LabViewId[], lighting: LabLighting, subgroup: string) => views.map((view) => step("Texturas", subgroup, view, "textured", lighting));
   const baseLight = step("Iluminación", "Luz base con shaders", "iso", "textured", "day", { effects: true });
   const animated = animations.flatMap((animation) => ANIMATION_SHOTS.map((shot) => step("Animaciones", animation.label, shot.view, shot.viewMode, "day", {
      animation: animation.id,
      label: `${VIEW_LABELS[shot.view]} · ${shot.viewMode === "skeleton" ? "Esqueleto" : "Texturizado"}`,
   })));

   if (mode === "normal") return [...uv(ALL_VIEWS), ...lit(["front", "right", "iso"], "day", "Texturizado con luces"), baseLight, ...animated];

   return [
      ...uv(ALL_VIEWS),
      ...lit(ALL_VIEWS, "day", `Texturizado · ${LAB_LIGHTING.day.label}`),
      ...(["evening", "rainy"] as LabLighting[]).flatMap((lighting) => lit(EFFECT_VIEWS, lighting, `Texturizado · ${LAB_LIGHTING[lighting].label}`)),
      baseLight,
      ...animated,
   ];
}

export interface LabPlanFilter { ids?: string[]; views?: string[]; viewModes?: string[] }

/** Narrows a plan to the shots that must be retaken after an edit; an empty filter keeps everything. */
export function filterLabPlan(plan: LabTestStep[], filter: LabPlanFilter): LabTestStep[] {
   return plan.filter((item) => (!filter.ids?.length || filter.ids.includes(item.id))
      && (!filter.views?.length || filter.views.includes(item.view))
      && (!filter.viewModes?.length || filter.viewModes.includes(item.viewMode)));
}