import { GRASS_SIDE_VARIANTS, TILE_VARIANTS } from "./groundTextures";

/** Stable variants and density thresholds shared by base tiles and sculpted banks. */
export function terrainVariant(ix: number, iz: number) {
   const n = Math.sin(ix * 91.3 + iz * 47.7) * 24634.6345;
   return Math.floor((n - Math.floor(n)) * TILE_VARIANTS);
}
/** Side variant of grass tiles, independent from the top variant. */
export function terrainSideVariant(ix: number, iz: number) {
   const n = Math.sin(ix * 31.7 + iz * 113.9) * 17391.2731;
   return Math.floor((n - Math.floor(n)) * GRASS_SIDE_VARIANTS);
}
export function terrainStoneRank(ix: number, iz: number) {
   const n = Math.sin(ix * 12.9898 + iz * 78.233) * 43758.5453;
   return n - Math.floor(n);
}
