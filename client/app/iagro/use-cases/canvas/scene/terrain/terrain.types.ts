//* @type Types
//* @context Canvas
//* @utility Shared types and constants for the cube-tile terrain.

import type { PathStoneSettings, TerrainCell } from "../../data/scenarioSchema";

export interface TerrainProps {
   tiles: number;
   includeCell?: (ix: number, iz: number) => boolean;
   heightAt?: (ix: number, iz: number) => number;
   cellAt?: (ix: number, iz: number) => TerrainCell | undefined;
   relief?: TerrainRelief;
   tileType: (ix: number, iz: number) => GroundTileType;
   seed?: number;
   /** Largest space between neighboring tiles, 0 to MAX_TILE_GAP. */
   gap?: number;
   /** Loose stones on grass and dirt tiles, 0 (none) to 1 (most). */
   stones?: number;
   pathStones?: PathStoneSettings;
}

export type GroundTileType = "grass" | "dirt" | "stone" | "soil" | "straw";

export const GROUND_TILE_TYPES: GroundTileType[] = ["grass", "dirt", "stone", "soil", "straw"];

export type TerrainRelief = "flat" | "mountains" | "ridges";

/** Side of one square tile in world units: a bit larger than the chicken (~1.3 long), so one hen fills one tile. */
export const TILE_SIZE = 1.5;

/** Hard limit of tiles per side. */
export const MAX_TILES = 40;

/** Vertical step of the relief, so heights read as stacked cubes. */
export const HEIGHT_STEP = 0.5;

/** Thickness of the top layer (grass, dirt, stone slab, furrowed soil) that sits over the dirt column. */
export const CAP_HEIGHT = 0.3;
/** Widest chip a tile edge can have, i.e. the largest space between neighbouring tiles. */
export const MAX_TILE_GAP = 0.085;
export const DEFAULT_TILE_GAP = 0.01;

/** Depth of the soil block under the ground level (y = 0). */
export const TILE_DEPTH = 0.6;
