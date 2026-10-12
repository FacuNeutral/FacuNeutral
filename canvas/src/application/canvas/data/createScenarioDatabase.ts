import type { ScenarioDatabase, SceneObject } from "./scenarioSchema";
import { MAIN_ENCLOSURE, MAIN_HOUSES, MAIN_TERRAIN_TILES } from "../scene/config/mainScene";
import { createRiverScenario } from "../scene/config/lateralRiver";


/** Original project layout for migrations and deterministic fixtures; never resets saved scenes. */
export function createScenarioDatabase(): ScenarioDatabase {
   const objects: SceneObject[] = Object.entries(MAIN_ENCLOSURE).flatMap(([variant, placements]) => placements.map((p) => ({
      id: p.id, object: "enclosure" as const, variant: variant as SceneObject["variant"],
      position: [p.position![0], variant.startsWith("wall") ? -0.05 : 0, p.position![2]] as [number, number, number],
      rotation: Math.round((p.rotationY ?? 0) * 180 / Math.PI) as SceneObject["rotation"], size: 1, free: false,
      open: variant === "gate" || variant === "double-gate",
   })));
   objects.push(...MAIN_HOUSES.map((p) => ({ id: p.id, object: "house" as const, variant: "white-slate" as const,
      position: [...p.position!] as [number, number, number], rotation: 0 as const, size: p.scale ?? 1, free: false })));
   const scenarios: ScenarioDatabase["scenarios"] = (["main-1", "main-3", "main-4", "testing"] as const).map((id) => ({
      id, name: id === "main-1" ? "Main 1 · Original" : id === "testing" ? "Testing" : `Main ${id.slice(-1)}`,
      hour: 12, ground: id === "main-1" ? "context" : "grass", tiles: MAIN_TERRAIN_TILES, objects: id === "main-1" ? objects : [],
   }));
   scenarios[1] = createRiverScenario(scenarios[0]);
   return { version: 1, scenarios };
}

