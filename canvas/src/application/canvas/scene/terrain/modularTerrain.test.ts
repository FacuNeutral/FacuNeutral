import { describe, expect, it } from "vitest";
import saved from "../../data/scenarios.json";
import { databaseSchema, terrainCellSchema } from "../../data/scenarioSchema";
import { createScenarioDatabase } from "../../data/createScenarioDatabase";
import { createRiverScenario, resizeRiverScenario, riverElevation } from "../config/lateralRiver";
import { createMiniLake, createModularTile, MODULAR_TILES, RIVER_LEVEL } from "./modularTilePresets";
import { cellSurfaceHeight, scenarioSurface } from "./terrainSurface";
import { perimeterBoulders } from "./TerrainStoneBorder";
import { TILE_SIZE } from "./terrain.types";
import { CLIFF_ROCK_GEOMETRIES } from "./cliffRockGeometry";
import { buildTerrain } from "./ModularTerrain";
import { isCoastalReed } from "./RiverPlants";

const db = databaseSchema.parse(saved), source = db.scenarios[0], scene = db.scenarios.find(s=>s.id==="main-3")!;
describe("curved lateral river", () => {
   it("chips modular land edges with the map gap while keeping water continuous", () => {
      const options = { tiles: 1, tileType: () => "grass" as const, stones: 0 };
      const flush = buildTerrain({ ...options, gap: 0 });
      const chipped = buildTerrain({ ...options, gap: 0.085 });
      const flooded = buildTerrain({ ...options, gap: 0.085, cellAt: () => ({ height: -0.5, waterLevel: RIVER_LEVEL }) });
      try {
         for (const surface of [flush.surfaces[0], chipped.surfaces[0], flooded.surfaces[4]]) surface.computeBoundingBox();
         expect(flush.surfaces[0].boundingBox!.max.x).toBeCloseTo(TILE_SIZE / 2);
         expect(chipped.surfaces[0].boundingBox!.max.x).toBeLessThan(TILE_SIZE / 2);
         expect(chipped.surfaces[0].boundingBox!.min.z).toBeGreaterThan(-TILE_SIZE / 2);
         expect(flooded.surfaces[4].boundingBox!.max.x).toBeCloseTo(TILE_SIZE / 2);
         expect(flooded.surfaces[4].boundingBox!.min.z).toBeCloseTo(-TILE_SIZE / 2);
      } finally {
         for (const built of [flush, chipped, flooded]) {
            built.surfaces.forEach(surface => surface.dispose());
            built.lines.dispose();
         }
      }
   });
   it("exposes every new terrain piece for painting and validates all rotations", () => {
      expect(MODULAR_TILES.map(([id])=>id)).toEqual(expect.arrayContaining(["bank","water","water-slope","bank-raised","border"]));
      for (const [id] of MODULAR_TILES) for (const angle of [0,90,180,270] as const) {
         const cell=terrainCellSchema.parse(createModularTile(id,angle));
         expect(cell.surface).toHaveLength(25);
         expect(cell.surface!.every(Number.isFinite)).toBe(true);
      }
   });
   it("keeps sloped water submerged and rotates its shallow edge", () => {
      const straight = createModularTile("water-slope"), turned = createModularTile("water-slope", 90);
      expect(straight.profile).toBe("slope");
      expect(Math.max(...straight.surface!)).toBeLessThan(RIVER_LEVEL);
      expect(straight.surface![0]).toBeLessThan(straight.surface![4]);
      expect(turned.surface![0]).toBeLessThan(turned.surface![20]);
   });
   it("makes seeded lakes with continuous seams, different outlines and bounded edits", () => {
      const flat = { ...source, tiles: 12, ground: "grass" as const, relief: "flat" as const, terrainCells: {} };
      const first = createMiniLake(flat, 0, 0, 2, 17), second = createMiniLake(flat, 0, 0, 2, 91);
      expect(first).toEqual(createMiniLake(flat, 0, 0, 2, 17));
      expect(first).not.toEqual(second);
      expect(first["0,0"].surface![12]).toBeLessThan(first["0,0"].waterLevel!);
      for (const [key, cell] of Object.entries(first)) {
         const [x, z] = key.split(",").map(Number);
         terrainCellSchema.parse(cell);
         for (const t of [0, 0.25, 0.5, 0.75, 1]) {
            expect(cellSurfaceHeight(cell, 1, t, 0)).toBeCloseTo(cellSurfaceHeight(first[`${x+1},${z}`], 0, t, 0), 6);
            expect(cellSurfaceHeight(cell, t, 1, 0)).toBeCloseTo(cellSurfaceHeight(first[`${x},${z+1}`], t, 0, 0), 6);
         }
      }
      const clipped = createMiniLake(flat, -6, -6, 3, 17);
      expect(Object.keys(clipped).every(key => key.split(",").map(Number).every(n => n >= -6 && n < 6))).toBe(true);
      expect(flat.terrainCells).toEqual({});
   });
   it("preserves small shoreline stones and keeps reeds only at the waterline", () => {
      const bank = createModularTile("bank-raised");
      const built = buildTerrain({ tiles: 1, tileType: () => "grass", cellAt: () => bank, stones: 0 });
      try { expect(built.rocks.length).toBeGreaterThan(0); expect(built.rocks.every(rock => rock.sx < 0.9)).toBe(true); }
      finally { built.surfaces.forEach(g => g.dispose()); built.lines.dispose(); }
      expect(isCoastalReed(bank, 0.75, 0.5)).toBe(false);
      const shore = createModularTile("bank");
      expect(isCoastalReed(shore, 0.75, 0.5)).toBe(true);
   });
   it("preserves all objects and moves the central assembly with two top rows free", () => {
      const result=createRiverScenario(source);
      expect(result.tiles).toBe(30);
      expect(result.objects).toHaveLength(source.objects.length);
      const before=source.objects.filter(o=>o.object==="enclosure"), after=result.objects.filter(o=>o.object==="enclosure");
      expect(Math.min(...after.map(o=>o.position[0]))).toBe((-15+1.5)*TILE_SIZE);
      const shift=after[0].position[0]-before[0].position[0];
      for(const object of before){
         const moved=result.objects.find(o=>o.id===object.id)!;
         expect(moved.position).toEqual([object.position[0]+shift,object.position[1],object.position[2]]);
      }
      expect(result.objects.filter(o=>o.object==="house")).toEqual(source.objects.filter(o=>o.object==="house"));
      expect(result.hour).toBe(source.hour);expect(result.lighting).toEqual(source.lighting);
      expect(scene.objects.map(o=>o.id).sort()).toEqual(source.objects.map(o=>o.id).sort());
      expect(scene.tiles).toBe(30);
   });
   it("keeps all water and relief seams continuous along the marked +Z lateral", () => {
      const generated = createRiverScenario(source), start=-15, end=14;
      for(let x=start;x<=end;x++)for(let z=end-5;z<=end;z++){
         const c=generated.terrainCells![`${x},${z}`];expect(c.waterLevel).toBe(RIVER_LEVEL);
         if(x<end)for(let t=0;t<=1;t+=0.125)expect(cellSurfaceHeight(c,1,t,0)).toBeCloseTo(cellSurfaceHeight(generated.terrainCells![`${x+1},${z}`],0,t,0),5);
         if(z<end)for(let t=0;t<=1;t+=0.125)expect(cellSurfaceHeight(c,t,1,0)).toBeCloseTo(cellSurfaceHeight(generated.terrainCells![`${x},${z+1}`],t,0,0),5);
         if(z===end)expect(scenarioSurface(generated,x*TILE_SIZE,z*TILE_SIZE).supportsObjects).toBe(false);
         if(z===end-5)expect(cellSurfaceHeight(c,0.5,0,0)).toBe(0);
      }
   });
   it("creates exactly two low coastal crests and an undulating shoreline", () => {
      const heights:number[]=[], coast:number[]=[];
      for(let i=0;i<=120;i++){
         const x=-15.5+i/4,t=i/120,z=14.5-3+0.6*Math.sin(t*Math.PI*4);
         coast.push(z);heights.push(riverElevation(x,z-0.65,30));
      }
      const peaks=heights.filter((h,i)=>i>0&&i<heights.length-1&&h>heights[i-1]&&h>heights[i+1]);
      expect(peaks).toHaveLength(2);expect(Math.max(...heights)).toBeLessThan(0.5);
      expect(Math.max(...coast)-Math.min(...coast)).toBeGreaterThan(1);
   });
   it("keeps large boulders on dry boundaries and leaves the exterior river edge open",()=>{
      const rocks=perimeterBoulders(scene);expect(rocks.length).toBeLessThan(120);
      expect(rocks.length).toBeGreaterThan(60);
      for(const rock of rocks) expect(rock.size[0]).toBeGreaterThan(1.2);
      expect(rocks.some(rock=>rock.position[2]>21)).toBe(false);
      expect(rocks.every(rock=>scenarioSurface(scene,rock.position[0],rock.position[2]).supportsObjects)).toBe(true);
   });
   it("adds three visibly different rock silhouettes with finite nondegenerate facets",()=>{
      expect(CLIFF_ROCK_GEOMETRIES).toHaveLength(7);
      const ratios=CLIFF_ROCK_GEOMETRIES.slice(4).map(geometry=>{
         const box=geometry.boundingBox!;
         const p=geometry.getAttribute("position");
         for(let i=0;i<p.count;i++)expect(Number.isFinite(p.getX(i)+p.getY(i)+p.getZ(i))).toBe(true);
         return (box.max.y-box.min.y)/(box.max.x-box.min.x);
      });
      expect(ratios[0]).toBeLessThan(0.6);
      expect(ratios[1]).toBeGreaterThan(1.3);
      expect(ratios[2]).toBeGreaterThan(ratios[0]);
   });
   it("extends the river when resizing and preserves inland edits",()=>{
      const lakeCells = createMiniLake(scene, 10, 0, 2, 17);
      const enlarged=resizeRiverScenario({...scene, terrainCells: lakeCells},32);
      expect(enlarged.objects).toEqual(scene.objects);
      const lakeCount = Object.entries(lakeCells).filter(([key,c]) => Number(key.split(",")[1]) < 9 && c.waterLevel !== undefined).length;
      expect(lakeCount).toBeGreaterThan(0);
      expect(Object.values(enlarged.terrainCells!).filter(c=>c.waterLevel!==undefined)).toHaveLength(32*6+lakeCount);
      expect(enlarged.terrainCells!["10,0"]).toEqual(lakeCells["10,0"]);
      expect(enlarged.terrainCells!["-16,15"].profile).toBe("river");
   });
   it("serializes the four active maps and restores older backups without map 2",()=>{
      for(const database of [createScenarioDatabase(),db]){
         expect(database.scenarios.map(s=>s.id)).toEqual(["main-1","main-3","main-4","testing"]);
         expect(databaseSchema.parse(JSON.parse(JSON.stringify(database)))).toEqual(database);
      }
      expect(databaseSchema.parse({...db,scenarios:[...db.scenarios,{...db.scenarios[2],id:"main-2"}]})).toEqual(db);
   });
});
