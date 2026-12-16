import type { Scenario } from "../../data/scenarioSchema";

/** Inclusive cell range of the playable terrain; defaults to the full square grid. */
export function sceneBounds(scene: Pick<Scenario, "tiles" | "bounds">) {
   const start = -Math.floor(scene.tiles / 2), end = start + scene.tiles - 1;
   return scene.bounds ?? { minX: start, maxX: end, minZ: start, maxZ: end };
}
