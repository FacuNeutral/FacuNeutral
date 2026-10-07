import { TILE_VARIANTS } from "./groundTextures";

/** Stable variants and density thresholds shared by base tiles and sculpted banks. */
export function terrainVariant(ix: number, iz: number) {
   const n = Math.sin(ix * 91.3 + iz * 47.7) * 24634.6345;
   return Math.floor((n - Math.floor(n)) * TILE_VARIANTS);
}
export function terrainStoneRank(ix: number, iz: number) {
   const n = Math.sin(ix * 12.9898 + iz * 78.233) * 43758.5453;
   return n - Math.floor(n);
}
