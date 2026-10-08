import { MAIN_TERRAIN_TILES } from "./mainScene";
import { FARMER_SECONDARY_ANIMATIONS } from "../../objects/entities/farmer/Farmer.types";
import { DEFAULT_TILE_GAP } from "../terrain/terrain.types";
import type { SandboxControlsState, SandboxSlot } from "../../ui/SandboxControls";
import { defaultSandboxVariant } from "./sandboxVariants";
import { isVegetation } from "../../shared/vegetationMotion";

type ScenarioId = "main" | "walls-and-fences" | "environment" | "orchard" | "rocks" | "flock" | "farmer-and-hen" | "nesting-boxes" | "houses" | "supply-systems" | "crop-covers";

const slot = (object: SandboxSlot["object"], animation: SandboxSlot["animation"] = isVegetation(object) ? "static" : "idle", variant = defaultSandboxVariant(object)): SandboxSlot => ({
   object, variant, animation, size: 1, secondary: [...FARMER_SECONDARY_ANIMATIONS],
});

export const SANDBOX_SCENARIOS: { id: ScenarioId; label: string; state: SandboxControlsState }[] = [
   {
      id: "main", label: "main",
      state: { scene: "main", hour: 12, ground: "context", relief: "flat", tiles: MAIN_TERRAIN_TILES, gap: 0.035, stones: 0, seed: 1,
         slots: [slot("house", "idle", "white-slate"), slot("house", "idle", "white-slate"), slot("house", "idle", "white-slate")], activeSlot: 0 },
   },
   {
      id: "walls-and-fences", label: "Paredes y cercas",
      state: { hour: 12, ground: "stone", relief: "flat", tiles: 11, gap: 0.035, stones: 0, seed: 1,
         slots: [slot("enclosure", "idle", "wall"), slot("enclosure", "idle", "wall-corner"), slot("enclosure", "idle", "fence"), slot("enclosure", "idle", "fence-corner"), slot("enclosure", "idle", "gate")], activeSlot: 0 },
   },
   {
      id: "supply-systems", label: "Agua y maíz",
      state: { hour: 12, ground: "dirt", relief: "flat", tiles: 9, gap: DEFAULT_TILE_GAP, stones: 0, seed: 1,
         slots: [
            { ...slot("supply-system", "manual", "water"), tankLevel: 0.7, containerLevel: 0.7 },
            { ...slot("supply-system", "manual", "corn"), tankLevel: 0.7, containerLevel: 0.7 },
         ], activeSlot: 0 },
   },
   {
      id: "crop-covers", label: "Toldo de cultivo",
      state: { hour: 12, ground: "grass", relief: "flat", tiles: 7, gap: DEFAULT_TILE_GAP, stones: 0, seed: 1,
         slots: [slot("crop-cover", "covered"), slot("crop-cover", "rolled")], activeSlot: 0 },
   },
   {
      id: "nesting-boxes", label: "Nidales",
      state: { hour: 12, ground: "dirt", relief: "flat", tiles: 5, gap: DEFAULT_TILE_GAP, stones: 0, seed: 1,
         slots: [slot("nesting-box", "idle", "soil"), slot("nesting-box", "idle", "straw"), slot("nesting-box", "idle", "eggs")], activeSlot: 0 },
   },
   {
      id: "houses", label: "Casas",
      state: { hour: 12, ground: "grass", relief: "flat", tiles: 11, gap: DEFAULT_TILE_GAP, stones: 0, seed: 1,
         slots: [slot("house", "idle", "white-slate"), slot("house", "idle", "brick-terracotta")], activeSlot: 0 },
   },
   {
      id: "rocks", label: "Rocas y musgo",
      state: { hour: 12, ground: "grass", relief: "flat", tiles: 5, gap: DEFAULT_TILE_GAP, seed: 1,
         slots: [slot("rock"), slot("rock", "idle", "moss")], activeSlot: 0 },
   },
   {
      id: "orchard", label: "Árboles y piedras",
      state: { hour: 12, ground: "grass", relief: "flat", tiles: 7, gap: DEFAULT_TILE_GAP, seed: 1,
         slots: [slot("tree", "static", "apple"), slot("tree", "static", "peach"), slot("rock"), slot("rock", "idle", "moss")], activeSlot: 0 },
   },
   {
      id: "environment", label: "Entorno",
      state: { hour: 12, ground: "grass", relief: "flat", tiles: 7, gap: DEFAULT_TILE_GAP, seed: 1,
         slots: [slot("rock"), slot("tree"), slot("round-leaf"), slot("long-leaf"), slot("flowers")], activeSlot: 0 },
   },
   {
      id: "flock", label: "Dos gallinas y gallo",
      state: { hour: 12, ground: "dirt", relief: "flat", tiles: 7, gap: DEFAULT_TILE_GAP, seed: 1,
         slots: [slot("chicken"), slot("chicken", "idle", "white"), slot("chicken", "idle", "rooster")], activeSlot: 0 },
   },
   {
      id: "farmer-and-hen", label: "Gallina y granjera",
      state: { hour: 12, ground: "grass", relief: "flat", tiles: 7, gap: DEFAULT_TILE_GAP, seed: 1,
         slots: [slot("chicken"), slot("farmer", "wait")], activeSlot: 0 },
   },
];

/** Fresh controls for every load so editing a scenario never changes its preset. */
export function createSandboxScenario(id: ScenarioId): SandboxControlsState {
   const { state } = SANDBOX_SCENARIOS.find((scenario) => scenario.id === id)!;
   return { ...state, slots: state.slots.map((entry) => ({ ...entry, secondary: [...entry.secondary] })) };
}

export function selectedSandboxScenario(value: SandboxControlsState): ScenarioId | "" {
   return SANDBOX_SCENARIOS.find(({ state }) =>
      state.scene === value.scene && state.hour === value.hour && state.ground === value.ground && state.relief === value.relief &&
      state.tiles === value.tiles && state.gap === value.gap && state.seed === value.seed &&
      (state.stones ?? 1) === (value.stones ?? 1) &&
      JSON.stringify(state.slots) === JSON.stringify(value.slots))?.id ?? "";
}
