import type { EnvironmentPlacement } from "../../shared/environmentModel";
import type { EnclosureVariant } from "../../objects/primary/enclosure/enclosureModel";
import { TILE_SIZE, type GroundTileType } from "../terrain/terrain.types";

/** Boundaries use tile edges, never tile centers; floors and structures share this contract. */
export const MAIN_GRID = { penStart: -8, divider: 0, gardenEnd: 12, back: -4, front: 6 };
export const gridEdge = (index: number) => (index - 0.5) * TILE_SIZE;
const left = gridEdge(MAIN_GRID.penStart), divider = gridEdge(MAIN_GRID.divider);
const right = gridEdge(MAIN_GRID.gardenEnd), back = gridEdge(MAIN_GRID.back), front = gridEdge(MAIN_GRID.front);
export const MAIN_FOOTPRINT = { width: right - left, depth: front - back, area: (right - left) * (front - back),
   penArea: (divider - left) * (front - back), gardenArea: (right - divider) * (front - back) };
export const MAIN_TERRAIN_TILES = 27;
export const MAIN_ENCLOSURE: Record<EnclosureVariant, EnvironmentPlacement[]> = {
   wall: [], "wall-window": [], "wall-fan": [], "wall-corner": [], fence: [], "fence-corner": [], gate: [], "double-gate": [], "metal-fence": [], "metal-gate": [], "wall-brick-broken": [],
};
const segment = (variant: EnclosureVariant, x: number, z: number, rotationY = 0) =>
   MAIN_ENCLOSURE[variant].push({ id: `main-${variant}-${x}-${z}`, position: [x, 0, z], rotationY });

for (let x = left + 1.5; x < divider; x += 3) segment(x === left + 7.5 ? "wall-window" : "wall", x, back);
for (let z = back + 1.5; z < front; z += 3) segment(z === back + 7.5 ? "wall-window" : "wall", left, z, Math.PI / 2);
for (let x = left + 1.5; x < right; x += 3) segment("fence", x, front);
for (let x = divider + 1.5; x < right; x += 3) segment(x === right - 1.5 ? "gate" : "fence", x, back);
for (let z = back + 1.5; z < front; z += 3) {
   segment("fence", right, z, Math.PI / 2);
   segment(z === back + 7.5 ? "double-gate" : "fence", divider, z, Math.PI / 2);
}

export const MAIN_HOUSES: EnvironmentPlacement[] = [-10.5, 1.5, 15].map((x, i) => ({
   id: `main-house-${i}`, position: [x, 0, back - 3.75], rotationY: 0, scale: 0.8,
}));

/** Classify whole tiles from the same integer boundaries used by the perimeter. */
export function mainGroundType(ix: number, iz: number): GroundTileType {
   if (iz >= MAIN_GRID.back && iz < MAIN_GRID.front) {
      if (ix >= MAIN_GRID.penStart && ix < MAIN_GRID.divider) return "dirt";
      if (ix >= MAIN_GRID.divider && ix < MAIN_GRID.gardenEnd) return "grass";
   }
   const crossPath = iz === MAIN_GRID.back - 1 && ix >= -7 && ix <= 10;
   const housePaths = [-7, 1, 10].includes(ix) && iz < MAIN_GRID.back;
   const gateApproach = ix === 10 && iz === MAIN_GRID.back - 1;
   return crossPath || housePaths || gateApproach ? "stone" : "grass";
}
