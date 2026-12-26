//* @type Config
//* @context Canvas
//* @utility Catalog of testable models for the model test lab (derived from the sandbox variants), view presets and the lab state shape (persisted by the dev server in `.canvas-test/settings.json`).

import type { SandboxObject, SandboxSlot } from "../../ui/SandboxControls";
import { SANDBOX_VARIANTS, changeSandboxObject, changeSandboxVariant } from "../../scene/config/sandboxVariants";
import type { GroundTileType } from "../../scene/terrain/terrain.types";

export const LAB_MAX_TILES = 8;

/** Add every new model here (an object without variants needs only its label). Models without a review show as "new". */
const LAB_OBJECTS: { object: SandboxObject; label: string }[] = [
   { object: "path-lantern", label: "Farola" },
   { object: "enclosure", label: "Cerco" },
   { object: "supply-system", label: "Suministro" },
   { object: "house", label: "Casa" },
   { object: "nesting-box", label: "Nidal" },
   { object: "crop-cover", label: "Toldo" },
   { object: "rock", label: "Roca" },
   { object: "tree", label: "Árbol" },
   { object: "bags-chest", label: "Cofre de toallas" },
   { object: "chicken-cage", label: "Cofre cerrado" },
   { object: "fan", label: "Ventilador" },
   { object: "feathers-bag", label: "Bolsa de plumas" },
   { object: "sensor-01", label: "Sensor IoT 01" },
   { object: "sensor-02", label: "Sensor IoT 02" },
   { object: "sensor-camera", label: "Cámara IoT" },
   { object: "rack", label: "Estante de almacén" },
   { object: "straw-stack", label: "Pila de paja" },
   { object: "tools", label: "Herramientas" },
   { object: "duck", label: "Pato · GLB" },
   { object: "chicken", label: "Gallina" },
   { object: "farmer", label: "Granjera" },
   { object: "flowers", label: "Flores" },
   { object: "round-leaf", label: "Planta hoja redonda" },
   { object: "long-leaf", label: "Planta hoja larga" },
];

export interface LabModel { id: string; label: string; object: SandboxObject; variant?: string; terrain?: "workshop" | "city" | "fuji-fountain" | "fuji-lake" | "fuji-trail" | "fuji" | "diamond" | "brain" | "portrait" | "phone" | "phone-tablet" | "sky-sun" | "sky-moon" | "loading" | "hologram" | "hologram-departure" | "grass" | "tiles" | "modular" | "straw-tiles" | "straw-modular" | "undulating" | "pen-litter" | "rain-puddles" | "landscape" | "optimization" | "house-inside" | "sensor-wall" | "camera-scan" | "access-point" | "corral-roof" | "corral-inside" | "corral-rain" | "corral-ground" | "corral-wiring" }

export const LAB_MODELS: LabModel[] = LAB_OBJECTS.flatMap(({ object, label }): LabModel[] => {
   const variants = SANDBOX_VARIANTS[object];
   if (!variants) return [{ id: object, label, object }];
   return variants.map((variant) => ({ id: `${object}:${variant.id}`, label: `${label} · ${variant.label}`, object, variant: variant.id }));
});

LAB_MODELS.push(
   { id: "portfolio:diamond", label: "Logo del portafolio", object: "none", terrain: "diamond" },
   { id: "portfolio:brain", label: "Cerebro binario", object: "none", terrain: "brain" },
   { id: "portfolio:portrait", label: "Retrato del portafolio", object: "none", terrain: "portrait" },
   { id: "device:phone", label: "Preview · teléfono metálico", object: "none", terrain: "phone" },
   { id: "device:tablet", label: "Preview · tablet metálica", object: "none", terrain: "phone-tablet" },
   { id: "network:access-point", label: "Red · punto de acceso", object: "none", terrain: "access-point" },
   { id: "corral:wiring", label: "Corral · actuadores y cableado", object: "none", terrain: "corral-wiring" },
   { id: "portfolio:workshop", label: "Portfolio · Mercado Circular", object: "none", terrain: "workshop" },
   { id: "portfolio:city", label: "Portfolio · Brújula Urbana", object: "none", terrain: "city" },
   { id: "portfolio:fuji-fountain", label: "Portfolio · Fuente del Fuji", object: "none", terrain: "fuji-fountain" },
   { id: "portfolio:fuji-lake", label: "Portfolio · Lago del Fuji", object: "none", terrain: "fuji-lake" },
   { id: "portfolio:fuji-trail", label: "Portfolio · Sendero del Fuji", object: "none", terrain: "fuji-trail" },
   { id: "portfolio:fuji", label: "Portfolio · Fuji y cerezo", object: "none", terrain: "fuji" },
   { id: "sky:sun", label: "Cielo · sol", object: "none", terrain: "sky-sun" },
   { id: "sky:moon", label: "Cielo · luna", object: "none", terrain: "sky-moon" },
   { id: "sensor-camera:scan", label: "Cámara IoT · cono láser corto", object: "sensor-camera", terrain: "camera-scan" },
   { id: "corral:ground", label: "Corral · piso al ras y paja procedural", object: "none", terrain: "corral-ground" },
   { id: "corral:roof", label: "Corral · cubierta de madera", object: "none", terrain: "corral-roof" },
   { id: "corral:rain", label: "Corral · ventanas cerradas por lluvia", object: "none", terrain: "corral-rain" },
   { id: "corral:inside", label: "Corral · cercos elevados e interior", object: "none", terrain: "corral-inside" },
   { id: "sensor-01:wall", label: "Sensor IoT 01 · montaje en pared", object: "sensor-01", terrain: "sensor-wall" },
   { id: "house:inside", label: "Casa · interior amueblado", object: "house", variant: "brick-terracotta", terrain: "house-inside" },
   { id: "loading:hologram", label: "Precarga · gallina holográfica", object: "none", terrain: "hologram" },
   { id: "loading:departure", label: "Precarga · picoteo final", object: "none", terrain: "hologram-departure" },
   { id: "loading:points", label: "Precarga · siluetas de puntos", object: "none", terrain: "loading" },
   { id: "terrain:grass", label: "Pasto · cuatro etapas", object: "none", terrain: "grass" },
   { id: "optimization:transition", label: "Optimization · contorno de transición", object: "none", terrain: "optimization" },
   { id: "terrain:landscape", label: "Paisaje · piedras, orilla y faroles", object: "none", terrain: "landscape" },
   { id: "terrain:rain-puddles", label: "Terreno · charcos de lluvia", object: "none", terrain: "rain-puddles" },
   { id: "terrain:pen-litter", label: "Corral · paja y plumas", object: "none", terrain: "pen-litter" },
   { id: "terrain:undulating", label: "Terreno · ondulación suave", object: "none", terrain: "undulating" },
   { id: "terrain:straw-tiles", label: "Terreno · paja", object: "none", terrain: "straw-tiles" },
   { id: "terrain:straw-modular", label: "Terreno modular · paja", object: "none", terrain: "straw-modular" },
   { id: "terrain:tiles", label: "Terreno · tierra y camino", object: "none", terrain: "tiles" },
   { id: "terrain:modular", label: "Terreno modular · tierra y camino", object: "none", terrain: "modular" },
);

export function labSlot(model: LabModel): SandboxSlot {
   const base: SandboxSlot = { object: "none", size: 1, animation: "idle" };
   const slot = changeSandboxObject(base, model.object);
   return model.variant ? changeSandboxVariant(slot, model.variant as NonNullable<SandboxSlot["variant"]>) : slot;
}

export type LabViewId = "top" | "front" | "back" | "left" | "right" | "bottom" | "iso";

export const LAB_VIEWS: { id: LabViewId; label: string; key: string; direction: [number, number, number] }[] = [
   { id: "top", label: "Arriba", key: "1", direction: [0, 1, 0.0001] },
   { id: "front", label: "Frente", key: "2", direction: [0, 0.18, 1] },
   { id: "back", label: "Atrás", key: "3", direction: [0, 0.18, -1] },
   { id: "left", label: "Izquierda", key: "4", direction: [-1, 0.18, 0] },
   { id: "right", label: "Derecha", key: "5", direction: [1, 0.18, 0] },
   { id: "bottom", label: "Abajo", key: "6", direction: [0, -1, 0.0001] },
   { id: "iso", label: "Iso", key: "7", direction: [1, 1, 1] },
];

export type LabReview = "checked" | "bug";

export interface LabState {
   modelId: string;
   view: LabViewId;
   effects: boolean;
   tiles: number;
   ground: GroundTileType;
   hour: number;
   reviews: Record<string, LabReview>;
}

const MODE_KEY = "poultry-track:canvas-mode";

export type CanvasMode = "lab" | "sandbox" | "editor";

export const DEFAULT_LAB_STATE: LabState = { modelId: LAB_MODELS[0].id, view: "iso", effects: false, tiles: 4, ground: "grass", hour: 12, reviews: {} };

/** Keeps only valid values so stored data can never break the lab. Persistence lives in `labTestApi.ts`. */
export function parseLabState(value: unknown): LabState {
   const saved = (typeof value === "object" && value !== null ? value : {}) as Partial<LabState>;
   const state: LabState = { ...DEFAULT_LAB_STATE, ...saved };
   if (!LAB_MODELS.some((model) => model.id === state.modelId)) state.modelId = DEFAULT_LAB_STATE.modelId;
   state.tiles = Math.min(LAB_MAX_TILES, Math.max(1, Math.round(state.tiles)));
   const reviews = typeof saved.reviews === "object" && saved.reviews !== null ? saved.reviews : {};
   state.reviews = Object.fromEntries(Object.entries(reviews).filter(([, review]) => review === "checked" || review === "bug"));
   return state;
}

/** Last canvas mode; the lab is the default so a fresh open shows it directly. */
export function loadCanvasMode(): CanvasMode {
   try {
      const mode = localStorage.getItem(MODE_KEY);
      return mode === "sandbox" || mode === "editor" || mode === "lab" ? mode : "lab";
   } catch {
      return "lab";
   }
}

export function saveCanvasMode(mode: CanvasMode) {
   try { localStorage.setItem(MODE_KEY, mode); } catch { /* storage unavailable */ }
}
