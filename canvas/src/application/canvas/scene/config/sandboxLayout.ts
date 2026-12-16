import { MAIN_HOUSES, MAIN_TERRAIN_TILES } from "./mainScene";
import type { SandboxControlsState } from "../../ui/SandboxControls";
import { TILE_SIZE, MAX_TILES } from "../terrain/terrain.types";
import { tileHeight } from "../terrain/terrainHeight";
import { objectSize, sandboxDimensions, sandboxGeometry, sandboxScale } from "./sandboxSizing";
import { geometryGroundHeight } from "../../shared/groundSupport";

/** Pack grounded objects on tile centers, expanding the floor when their footprints grow. */
export function sandboxLayout(controls: SandboxControlsState) {
   if (controls.scene === "main") {
      const positions = controls.slots.map((slot, i): [number, number, number] => {
         const [x, , z] = MAIN_HOUSES[i]?.position ?? [i * 3 - 6, 0, 9];
         const geometry = sandboxGeometry(slot);
         const scale = sandboxScale(slot) * (slot.object === "house" ? 0.8 : 1);
         const y = geometry ? geometryGroundHeight(geometry, x, z, scale, controls.relief, controls.seed)
            : tileHeight(controls.relief, x / TILE_SIZE, z / TILE_SIZE, controls.seed);
         return [x, y, z];
      });
      const extent = Math.max((MAIN_TERRAIN_TILES - 1) * TILE_SIZE / 2, ...positions.flatMap(([x, , z], i) => {
         const dimensions = sandboxDimensions(controls.slots[i]);
         const scale = objectSize(controls.slots[i]) * (controls.slots[i].object === "house" ? 0.8 : 1);
         return [Math.abs(x) + dimensions.width * scale / 2, Math.abs(z) + dimensions.depth * scale / 2];
      }));
      const minimumTiles = Math.min(MAX_TILES, 2 * Math.ceil((extent - TILE_SIZE / 2) / TILE_SIZE) + 1);
      return { positions, tiles: Math.max(controls.tiles, minimumTiles), minimumTiles };
   }
   const sizes = controls.slots.map((slot) => {
      const d = sandboxDimensions(slot), size = objectSize(slot);
      return { width: d.width * size, depth: d.depth * size };
   });
   const backCount = sizes.length > 3 ? sizes.length - 3 : sizes.length;
   const rows = sizes.length > 3 ? [sizes.slice(0, backCount), sizes.slice(backCount)] : [sizes];
   const rowDepths = rows.map((row) => Math.max(TILE_SIZE, ...row.map((s) => s.depth)));
   const rowDistance = rows.length > 1 ? Math.ceil(((rowDepths[0] + rowDepths[1]) / 2 + 0.6) / TILE_SIZE) * TILE_SIZE : 0;
   const centers: [number, number][] = [];
   rows.forEach((row, index) => {
      const offsets = [0];
      for (let i = 1; i < row.length; i++) offsets.push(offsets[i - 1] + Math.ceil(Math.max(1.5, (row[i - 1].width + row[i].width) / 2 + 0.5) / TILE_SIZE) * TILE_SIZE);
      const midpoint = Math.round((offsets[offsets.length - 1] ?? 0) / (2 * TILE_SIZE)) * TILE_SIZE;
      row.forEach((_, i) => centers.push([offsets[i] - midpoint, rows.length === 1 ? 0 : index === 0 ? -Math.ceil(rowDistance / (2 * TILE_SIZE)) * TILE_SIZE : Math.floor(rowDistance / (2 * TILE_SIZE)) * TILE_SIZE]));
   });
   const extent = Math.max(TILE_SIZE, ...centers.flatMap(([x, z], i) => [Math.abs(x) + sizes[i].width / 2, Math.abs(z) + sizes[i].depth / 2]));
   const minimumTiles = Math.min(MAX_TILES, Math.max(4, 2 * Math.ceil(extent / TILE_SIZE) + 1));
   const tiles = Math.max(controls.tiles, minimumTiles);
   const positions = centers.map(([x, z], i): [number, number, number] => {
      const geometry = sandboxGeometry(controls.slots[i]);
      if (geometry) return [x, geometryGroundHeight(geometry, x, z, sandboxScale(controls.slots[i]), controls.relief, controls.seed), z];
      const width = sizes[i].width, depth = sizes[i].depth;
      // A flat base touches the highest tile under its footprint without cutting through slopes.
      const minX = Math.floor((x - width / 2 + TILE_SIZE / 2) / TILE_SIZE);
      const maxX = Math.ceil((x + width / 2 - TILE_SIZE / 2) / TILE_SIZE);
      const minZ = Math.floor((z - depth / 2 + TILE_SIZE / 2) / TILE_SIZE);
      const maxZ = Math.ceil((z + depth / 2 - TILE_SIZE / 2) / TILE_SIZE);
      let y = tileHeight(controls.relief, x / TILE_SIZE, z / TILE_SIZE, controls.seed);
      for (let ix = minX; ix <= maxX; ix++) for (let iz = minZ; iz <= maxZ; iz++) y = Math.max(y, tileHeight(controls.relief, ix, iz, controls.seed));
      return [x, y, z];
   });
   return { positions, tiles, minimumTiles };
}
