import { useMemo } from "react";
import type { Scenario } from "../../data/scenarioSchema";
import { sceneBounds } from "./sceneBounds";
import { TILE_DEPTH, TILE_SIZE } from "./terrain.types";

/** Earth brown of the single block under the whole map (hides the global-light background). */
const BASE_BG_COLOR = "#936039";

type BaseBgScene = Pick<Scenario, "tiles" | "bounds" | "terrainCells">;

/** Inclusive cell range actually rendered: the scene bounds trimmed to the outermost cells that are present. */
function renderedExtent(scene: BaseBgScene) {
   const b = sceneBounds(scene);
   let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
   for (let z = b.minZ; z <= b.maxZ; z++) for (let x = b.minX; x <= b.maxX; x++) {
      if (scene.terrainCells?.[`${x},${z}`]?.present === false) continue;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
   }
   return minX > maxX ? null : { minX, maxX, minZ, maxZ };
}

/** One solid block with the same footprint as the rendered terrain; it follows bounds and removed tiles live. `offset` moves it up/down and `thickness` extends it downwards from its top. */
export default function BaseBg({ scene, offset = 0, thickness = TILE_DEPTH }: { scene: BaseBgScene; offset?: number; thickness?: number }) {
   const extent = useMemo(() => renderedExtent(scene), [scene.tiles, scene.bounds, scene.terrainCells]);
   if (!extent) return null;
   const width = (extent.maxX - extent.minX + 1) * TILE_SIZE, length = (extent.maxZ - extent.minZ + 1) * TILE_SIZE;
   const top = offset - 0.01, height = Math.max(0.02, thickness - 0.01);
   return <mesh name="base-bg" position={[(extent.minX + extent.maxX) / 2 * TILE_SIZE, top - height / 2, (extent.minZ + extent.maxZ) / 2 * TILE_SIZE]} receiveShadow>
      <boxGeometry args={[width, height, length]} />
      <meshStandardMaterial color={BASE_BG_COLOR} roughness={1} />
   </mesh>;
}
