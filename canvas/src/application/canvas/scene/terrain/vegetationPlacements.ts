import type { TerrainProps } from "./terrain.types";
import { MAX_TILES, TILE_SIZE } from "./terrain.types";
import { cellSurfaceHeight } from "./terrainSurface";
import { tileHeight } from "./terrainHeight";
import { vegetationStages, type TerrainVegetation, type VegetationStage } from "../../shared/terrainVegetation";

export interface VegetationPlacement {
   type: TerrainVegetation; stage: VegetationStage;
   position: [number, number, number]; rotationY: number; scale: number;
}
const flowers: TerrainVegetation[] = ["sunflowers", "daisies", "dandelions", "seed-heads", "cosmos", "blue-flowers", "clover", "flower-spikes", "poppies"];
const noise = (n: number) => { const value = Math.sin(n * 127.1 + 311.7) * 43758.5453; return value - Math.floor(value); };

/** Deterministic layouts survive editing, undo and reload without reshuffling. */
export function vegetationPlacements({ tiles, cellAt, heightAt, includeCell, relief = "flat", seed = 1 }: TerrainProps): VegetationPlacement[] {
   const result: VegetationPlacement[] = [];
   const count = Math.max(1, Math.min(MAX_TILES, Math.round(tiles))), start = -Math.floor(count / 2);
   for (let x = start; x < start + count; x++) for (let z = start; z < start + count; z++) {
      const cell = cellAt?.(x, z), type = cell?.vegetation;
      if (!cell || (!type && !cell.overgrown) || cell.present === false || (includeCell && !includeCell(x, z))) continue;
      const angle = (cell.orientation ?? 0) * Math.PI / 180;
      const add = (kind: TerrainVegetation, state: VegetationStage, px: number, pz: number, scale: number, spin: number) => {
         const rx = px * Math.cos(angle) + pz * Math.sin(angle), rz = -px * Math.sin(angle) + pz * Math.cos(angle);
         const h = cellSurfaceHeight(cell, rx / TILE_SIZE + 0.5, rz / TILE_SIZE + 0.5, heightAt?.(x, z) ?? tileHeight(relief, x, z, seed));
         if (cell.waterLevel !== undefined && h < cell.waterLevel + 0.015) return;
         result.push({ type: kind, stage: state, position: [x * TILE_SIZE + rx, h + 0.004, z * TILE_SIZE + rz], rotationY: angle + spin, scale });
      };
      if (cell.overgrown) {
         const patchSeed = x * 43 + z * 113;
         for (let row = 0; row < 6; row++) for (let col = 0; col < 6; col++) {
            const i = patchSeed + row * 6 + col;
            const px = (col - 2.5) * 0.19 + (noise(i) - 0.5) * 0.09;
            const pz = (row - 2.5) * 0.19 + (noise(i + 60) - 0.5) * 0.09;
            const edge = row === 0 || row === 5 || col === 0 || col === 5;
            add("tall-grass", edge ? 2 : 3, px, pz, 1.55 + noise(i + 120) * 0.45, noise(i + 180) * Math.PI * 2);
         }
         add("seed-heads", 0, -0.25, 0.31, 1.55, noise(patchSeed) * Math.PI * 2);
         add("flower-spikes", 0, 0.34, -0.22, 1.35, noise(patchSeed + 1) * Math.PI * 2);
      }
      if (!type) continue;
      const stage = (vegetationStages(type) ? cell.growth ?? 0 : 0) as VegetationStage;
      if (type === "tomatoes") {
         add(type, stage, -0.26, 0.22, 1, 0.4); add(type, stage, 0.23, -0.24, 1.08, 2.7);
      } else if (type === "sunflowers-dirt") {
         // Bare dirt, no understorey; sunflowers are 25% larger than the meadow ones.
         [[-0.26, 0.22, 1, 0.4], [0.23, -0.24, 1.08, 2.7], [0.02, 0.02, 0.55, 1.5]].forEach(([px, pz, scale, spin]) => add("sunflowers", 0, px, pz, scale * 1.25, spin));
      } else if (type === "wheat" || type === "tall-grass") {
         const side = type === "wheat" ? 5 : stage < 2 ? 4 : 6;
         for (let row = 0; row < side; row++) for (let col = 0; col < side; col++) {
            const i = row * side + col;
            if (stage === 0 && type === "wheat" && (row === 2 || col === 2)) continue;
            // Keep alternating grid positions to halve wheat density across the whole tile.
            if (type === "wheat" && i % 2 === 0) continue;
            const px = (col / (side - 1) - 0.5) * 1.12 + (noise(i) - 0.5) * 0.06;
            const pz = (row / (side - 1) - 0.5) * 1.12 + (noise(i + 60) - 0.5) * 0.06;
            const state = type === "wheat" && stage === 3 ? (row > 2 && col > 1 ? 3 : 1) : stage;
            add(type, state, px, pz, 0.85 + noise(i + 120) * 0.25, stage === 3 || stage === 2 && type === "wheat" ? 0 : noise(i + 180) * Math.PI * 2);
         }
      } else {
         // A sparse grass understorey is bundled with every flower terrain.
         for (let i = 0; i < 18; i++) {
            const a = i * 2.4, r = i < 12 ? 0.58 : 0.3;
            add("tall-grass", 0, Math.sin(a) * r, Math.cos(a) * r, 0.55 + noise(i) * 0.4, a);
         }
         if (type === "meadow") flowers.forEach((kind, i) => {
            const px = (i % 3 - 1) * 0.39, pz = (Math.floor(i / 3) - 1) * 0.39;
            add(kind, 0, px, pz, 0.65 + noise(i) * 0.18, i * 2.4);
         });
         else [[-0.28, 0.21, 0.8], [0.15, -0.25, 1], [0.29, 0.28, 0.68]].forEach(([px, pz, scale], i) => add(type, 0, px, pz, scale, i * 1.4));
      }
   }
   return result;
}
