import type { Scenario, TerrainCell } from "../../data/scenarioSchema";
import { RIVER_BED, RIVER_LEVEL } from "../terrain/modularTilePresets";

const smooth = (t: number) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

/** The reference's left edge is +Z; its upward direction is -X. */
export function riverElevation(x: number, z: number, tiles: number) {
   const start = -Math.floor(tiles / 2), edge = start + tiles - 0.5;
   const t = (x - start + 0.5) / tiles;
   const coast = edge - 3 + 0.6 * Math.sin(t * Math.PI * 4);
   const distance = coast - z;
   const crest = 0.15 + 0.32 * Math.sin(t * Math.PI * 2) ** 2;
   if (distance < 0.65) return RIVER_BED + (crest - RIVER_BED) * smooth((distance + 0.55) / 1.2);
   return crest * (1 - smooth((distance - 0.65) / 1.3));
}

export function createRiverScenario(source: Scenario): Scenario {
   const scene = moveCentralAssembly(source, 30);
   scene.id = "main-3";
   scene.name = "Escenario real";
   scene.terrainStyle = "riverbank";
   scene.stoneBorder = true;
   return resizeRiverScenario(scene, scene.tiles);
}

/** Translate the enclosure, its contents and painted floors, leaving two northern rows. */
export function moveCentralAssembly(source: Scenario, tiles: number): Scenario {
   const scene = structuredClone(source);
   scene.tiles = tiles;
   const enclosure = source.objects.filter(o => o.object === "enclosure");
   if (!enclosure.length) return scene;
   const minX = Math.min(...enclosure.map(o => o.position[0])), maxX = Math.max(...enclosure.map(o => o.position[0]));
   const minZ = Math.min(...enclosure.map(o => o.position[2])), maxZ = Math.max(...enclosure.map(o => o.position[2]));
   const target = (-Math.floor(tiles / 2) + 1.5) * 1.5;
   const shift = Math.round((target - minX) / 1.5) * 1.5;
   scene.objects = source.objects.map(o => {
      const inside = o.object !== "house" && o.position[0] >= minX && o.position[0] <= maxX && o.position[2] >= minZ && o.position[2] <= maxZ;
      return o.object === "enclosure" || inside ? { ...o, position: [o.position[0] + shift, o.position[1], o.position[2]] } : o;
   });
   const cells = { ...source.terrainCells };
   const floors: [string, TerrainCell][] = [];
   for (let z = Math.ceil(minZ / 1.5); z <= Math.floor(maxZ / 1.5); z++) {
      for (let x = Math.ceil(minX / 1.5); x <= Math.floor(maxX / 1.5); x++) {
         const cell = source.terrainCells?.[`${x},${z}`] ?? { type: source.ground === "context" ? x < 0 ? "dirt" : "grass" : source.ground, height: 0 };
         floors.push([`${x + shift / 1.5},${z}`, cell]);
         cells[`${x},${z}`] = { type: "grass", height: 0 };
      }
   }
   for (const [key, cell] of floors) cells[key] = structuredClone(cell);
   scene.terrainCells = cells;
   return scene;
}

/** A shared world-space field joins every facet and keeps both river ends open. */
export function resizeRiverScenario(source: Scenario, tiles: number): Scenario {
   const scene = structuredClone(source);
   scene.tiles = tiles;
   scene.terrainCells = { ...scene.terrainCells };
   const previousEnd = -Math.floor(source.tiles / 2) + source.tiles - 1;
   for (const [key, cell] of Object.entries(scene.terrainCells)) {
      const z = Number(key.split(",")[1]);
      // Keep inserted inland lakes when extending the generated lateral river.
      if (cell.waterLevel !== undefined && z >= previousEnd - 5 && z <= previousEnd) delete scene.terrainCells[key];
   }
   const start = -Math.floor(tiles / 2), end = start + tiles - 1;
   for (let z = end - 5; z <= end; z++) for (let x = start; x <= end; x++) {
      const surface: number[] = [];
      for (let v = 0; v <= 4; v++) for (let u = 0; u <= 4; u++) {
         surface.push(+riverElevation(x - 0.5 + u / 4, z - 0.5 + v / 4, tiles).toFixed(6));
      }
      const cell: TerrainCell = { present: true, type: "grass", height: surface[12], surface,
         profile: Math.max(...surface) <= RIVER_LEVEL ? "river" : "bank", waterLevel: RIVER_LEVEL };
      scene.terrainCells[`${x},${z}`] = cell;
   }
   return scene;
}
