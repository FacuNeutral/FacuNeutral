import type { TerrainProps } from "./Terrain";
import { cellSurfaceHeight } from "./terrainSurface";
import { TILE_SIZE } from "./terrain.types";
import type { AquaticPlacement } from "../../objects/environmental/aquatic-wildlife/AquaticWildlife";
import type { WaterPlant } from "./RiverPlants";

type WaterCell = { x: number; z: number; level: number; safe: boolean; population?: "empty" | "frog" | "fish" };

/** Sparse, deterministic wildlife; open boundary water is the river, enclosed water is a lake. */
export function aquaticPlacements({ tiles, cellAt, includeCell }: Pick<TerrainProps, "tiles" | "cellAt" | "includeCell">) {
   const start = -Math.floor(tiles / 2), end = start + tiles - 1;
   const water = new Map<string, WaterCell>();
   for (let z = start; z <= end; z++) for (let x = start; x <= end; x++) {
      const cell = cellAt?.(x, z);
      if (cell?.present === false || cell?.waterLevel === undefined || (includeCell && !includeCell(x, z))) continue;
      if (cellSurfaceHeight(cell, 0.5, 0.5, 0) >= cell.waterLevel) continue;
      // The complete swim envelope must remain below the fish, including its belly.
      const safe = [0.15, 0.25, 0.5, 0.75, 0.85].every(u =>
         [0.15, 0.25, 0.5, 0.75, 0.85].every(v => cellSurfaceHeight(cell, u, v, 0) < cell.waterLevel! - 0.18));
      water.set(`${x},${z}`, { x, z, level: cell.waterLevel, safe, population: cell.waterPopulation });
   }
   const river: WaterCell[] = [], lakes: WaterCell[][] = [];
   const unseen = new Set(water.keys());
   while (unseen.size) {
      const queue = [unseen.values().next().value!], component: typeof river = [];
      unseen.delete(queue[0]);
      let boundary = false;
      for (let i = 0; i < queue.length; i++) {
         const cell = water.get(queue[i])!;
         component.push(cell);
         boundary ||= cell.x === start || cell.x === end || cell.z === start || cell.z === end;
         for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const key = `${cell.x + dx},${cell.z + dz}`;
            if (water.get(key)?.level === cell.level && unseen.delete(key)) queue.push(key);
         }
      }
      if (boundary && !component.some(c => c.population)) river.push(...component.filter(c => c.safe));
      else lakes.push(component.filter(c => c.safe));
   }
   const fish: AquaticPlacement[] = [], frogs: AquaticPlacement[] = [], platforms: WaterPlant[] = [];
   const addFrog = (frog: WaterCell, color: "green" | "teal" | "amber" = "green") => {
      const x = frog.x * TILE_SIZE, z = frog.z * TILE_SIZE, y = frog.level + 0.025;
      const phase = rank(frog.x, frog.z) * Math.PI * 2;
      frogs.push({ x: x - 0.38, y, z, phase, color, destination: { x: x + 0.38, y, z } });
      for (const offset of [-0.38, 0.38]) platforms.push({ x: x + offset, y, z, size: 1.4, angle: phase });
   };
   const swimRadius = (c: WaterCell) => {
      // Test the whole route plus the fish's footprint against the edited shoreline.
      for (const radius of [{ x: 1.5, z: 0.7 }, { x: 1.1, z: 0.5 }, { x: 0.75, z: 0.36 }, { x: 0.5, z: 0.28 }, { x: 0.26, z: 0.18 }]) {
         let valid = true;
         for (let i = 0; i < 64 && valid; i++) for (const [ox, oz] of [[0, 0], [-0.23, 0], [0.23, 0], [0, -0.23], [0, 0.23]]) {
            const a = i / 64 * Math.PI * 2;
            const x = c.x + (Math.cos(a) * radius.x + ox) / TILE_SIZE, z = c.z + (Math.sin(a) * radius.z + oz) / TILE_SIZE;
            const ix = Math.floor(x + 0.5), iz = Math.floor(z + 0.5), cell = cellAt?.(ix, iz);
            if (ix < start || ix > end || iz < start || iz > end || cell?.present === false || cell?.waterLevel !== c.level
               || (includeCell && !includeCell(ix, iz)) || cellSurfaceHeight(cell, x - ix + 0.5, z - iz + 0.5, 0) >= c.level - 0.18) { valid = false; break; }
         }
         if (valid) return radius;
      }
      return { x: 0.26, z: 0.18 };
   };
   let coastalJumpers = 0;
   const habitats = [{ cells: river, population: "river" }, ...lakes.map(cells => ({ cells, population: cells[0]?.population ?? "frog" }))];
   for (const { cells, population } of habitats) {
      if (population === "empty") continue;
      const ranked = [...cells].sort((a, b) => rank(a.x, a.z) - rank(b.x, b.z));
      const frog = population === "river" || population === "frog" ? ranked[0] : undefined;
      if (frog) addFrog(frog);
      if (population === "river" && ranked.length) {
         const minX = Math.min(...ranked.map(c => c.x)), maxX = Math.max(...ranked.map(c => c.x));
         for (const [target, color] of [[minX + 2, "teal"], [maxX - 2, "amber"]] as const) {
            const candidate = [...ranked].sort((a, b) => Math.abs(a.x - target) - Math.abs(b.x - target) || rank(a.x, a.z) - rank(b.x, b.z))
               .find(c => frogs.every(p => Math.hypot(c.x * TILE_SIZE - p.x, c.z * TILE_SIZE - p.z) > TILE_SIZE * 2));
            if (candidate) addFrog(candidate, color);
         }
      }
      if (population === "frog") continue;
      const limit = population === "river" ? 7 : 2;
      let count = 0;
      // Prioritize the shallowest safe cells so jumping fish remain close to the coast.
      const shorelineDistance = (c: WaterCell) => {
         for (let radius = 1; radius <= 3; radius++) for (let dz = -radius; dz <= radius; dz++) for (let dx = -radius; dx <= radius; dx++) {
            if (c.x + dx < start || c.x + dx > end || c.z + dz < start || c.z + dz > end) continue;
            const neighbor = cellAt?.(c.x + dx, c.z + dz);
            if (neighbor?.present !== false && (neighbor?.waterLevel === undefined || cellSurfaceHeight(neighbor, 0.5, 0.5, 0) >= c.level)) return radius;
         }
         return 4;
      };
      if (population === "river") ranked.sort((a, b) => shorelineDistance(a) - shorelineDistance(b) || rank(a.x, a.z) - rank(b.x, b.z));
      for (const c of ranked) {
         if (count >= limit) break;
         const x = c.x * TILE_SIZE, z = c.z * TILE_SIZE;
         if (fish.some(p => Math.hypot(x - p.x, z - p.z) < TILE_SIZE * 2.5)
            || frogs.some(p => Math.hypot(x - p.x, z - p.z) < TILE_SIZE * 1.2)) continue;
         const jumping = population === "river" && coastalJumpers < 3 && shorelineDistance(c) <= 2;
         fish.push({ x, y: c.level - 0.11, z, phase: rank(c.x, c.z) * Math.PI * 2, jumping, swimRadius: swimRadius(c) });
         if (jumping) coastalJumpers++;
         count++;
      }
   }
   return { fish, frogs, platforms };
}

function rank(x: number, z: number) {
   const n = Math.sin(x * 127.1 + z * 311.7 + 19.3) * 43758.5453;
   return n - Math.floor(n);
}
