import { GRASS_SIDE_VARIANTS, TILE_VARIANTS } from "./groundTextures";

/** Use grass-02 on every tile in both terrain renderers. */
export function terrainGrassVariant(_ix: number, _iz: number) {
   return 1;
}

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

/** Local noise minima give the feather variant about 8% coverage, with at least two tile widths between centers.
 * Ties use grid order so even equal ranks cannot produce nearby feather tiles. */
export function terrainStrawVariant(ix: number, iz: number) {
   const rank = terrainStoneRank(ix + 317, iz - 193);
   for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
      if ((!dx && !dz) || dx * dx + dz * dz > 4) continue;
      const other = terrainStoneRank(ix + dx + 317, iz + dz - 193);
      if (other < rank || (other === rank && (dz < 0 || (dz === 0 && dx < 0)))) return 0;
   }
   return 1;
}
