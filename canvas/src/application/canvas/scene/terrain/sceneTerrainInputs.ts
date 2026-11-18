import type { Scenario } from "../../data/scenarioSchema";
import { mainGroundType } from "../config/mainScene";
import type { TerrainProps } from "./terrain.types";
import { sceneBounds } from "./sceneBounds";
import { tileHeight } from "./terrainHeight";
import { undulatingCell } from "./terrainSurface";

/** Resolve the same authored terrain and deck cutouts for live and prebuilt scenes. */
export function sceneTerrainInputs(scene: Scenario, support: Scenario, rendered: Pick<Scenario, "tiles" | "bounds">) {
   const cells = new Map<string, ReturnType<typeof undulatingCell>>();
   const bounds = sceneBounds(scene);
   for (let z = bounds.minZ; z <= bounds.maxZ; z++) for (let x = bounds.minX; x <= bounds.maxX; x++) {
      const key = `${x},${z}`, source = support.terrainCells?.[key];
      // The structural deck owns the visible surface; keep terrain below its boards.
      const covered = source && source !== scene.terrainCells?.[key];
      const cell = covered ? { ...source, height: source.height! - .05, surface: source.surface!.map(y => y - .05) } : source;
      cells.set(key, undulatingCell(scene, x, z, cell));
   }
   const b = sceneBounds(rendered);
   const cellAt: NonNullable<TerrainProps["cellAt"]> = (x, z) =>
      x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ ? { present: false } : cells.get(`${x},${z}`);
   const heightAt = (x: number, z: number) => cellAt(x, z)?.height ?? tileHeight(scene.relief ?? "flat", x, z, scene.seed ?? 1);
   const tileType: TerrainProps["tileType"] = (x, z) => cellAt(x, z)?.type ?? (scene.ground === "context" ? mainGroundType(x, z) : scene.ground);
   const riverCell = (cell: ReturnType<typeof cellAt>) => cell?.waterLevel !== undefined || !!cell?.surface || !!cell?.vegetation;
   const isRiverCell = (x: number, z: number) => riverCell(cellAt(x, z));
   const terrain = { tiles: scene.tiles, cellAt, heightAt, tileType, stones: scene.stones ?? 0, pathStones: scene.pathStones, gap: scene.gap ?? 0.035 };
   return { terrain, isRiverCell, isLandCell: (x: number, z: number) => !isRiverCell(x, z), hasRiverCells: [...cells.values()].some(riverCell) };
}
