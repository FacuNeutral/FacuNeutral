import { describe, expect, it } from "vitest";
import { vegetationPlacements } from "./vegetationPlacements";
import { createModularTile } from "./modularTilePresets";
import { terrainCellSchema, databaseSchema } from "../../data/scenarioSchema";
import { VEGETATION_TYPES, vegetationStages, type VegetationStage } from "../../shared/terrainVegetation";
import { vegetationModel } from "../../objects/environmental/terrain-vegetation/vegetationModel";
import { createEditorStore } from "@/iagro/use-cases/zustand/editor/editor.store";
import { createScenarioDatabase } from "../../data/createScenarioDatabase";

describe("decorated terrain", () => {
   it("persists every type and exposes four states only for grass and crops", () => {
      for (const type of VEGETATION_TYPES) {
         const states = vegetationStages(type);
         expect(states?.length ?? 1).toBe(["tall-grass", "tomatoes", "wheat"].includes(type) ? 4 : 1);
         for (let stage = 0; stage < (states?.length ?? 1); stage++) {
            const cell = createModularTile(type, 90, stage as VegetationStage);
            expect(terrainCellSchema.parse(cell)).toEqual(cell);
            const placements = vegetationPlacements({ tiles: 1, cellAt: () => cell, tileType: () => cell.type! });
            expect(placements.length).toBeGreaterThan(0);
            for (const plant of placements) {
               const geometry = vegetationModel(plant.type, plant.stage).geometry;
               expect(Array.from(geometry.getAttribute("position").array).every(Number.isFinite)).toBe(true);
               expect(geometry.boundingBox!.min.y).toBeCloseTo(0);
               expect(geometry.boundingBox!.max.y).toBeGreaterThan(0.05);
            }
         }
      }
   });
   it("places roots on slopes and omits missing, filtered and submerged cells", () => {
      const cell = { ...createModularTile("tall-grass"), surface: Array.from({ length: 25 }, (_, i) => i % 5 / 4), height: 2 };
      const props = { tiles: 1, tileType: () => "grass" as const, cellAt: () => cell };
      for (const p of vegetationPlacements(props)) expect(p.position[1]).toBeCloseTo(2 + p.position[0] / 1.5 + 0.004);
      expect(vegetationPlacements({ ...props, cellAt: () => ({ ...cell, present: false }) })).toHaveLength(0);
      expect(vegetationPlacements({ ...props, includeCell: () => false })).toHaveLength(0);
      expect(vegetationPlacements({ ...props, cellAt: () => ({ ...cell, waterLevel: 10 }) })).toHaveLength(0);
   });
   it("retains land height when growing, round trips saved data, and replays changes", () => {
      const store = createEditorStore();
      store.setState({ db: createScenarioDatabase(), ready: true, scenarioId: "testing" });
      store.getState().patchScenario({ terrainCells: { "0,0": { height: 2, type: "grass" } } });
      store.getState().set({ terrainTool: "paint", terrainPreset: "tomatoes", terrainGrowth: 3 });
      store.getState().applyTerrain(["0,0"]);
      const cell = () => store.getState().db.scenarios.find(s => s.id === "testing")!.terrainCells!["0,0"];
      expect(cell()).toMatchObject({ vegetation: "tomatoes", growth: 3, height: 2 });
      expect(databaseSchema.parse(JSON.parse(JSON.stringify(store.getState().db)))).toEqual(store.getState().db);
      store.getState().undo(); expect(cell().vegetation).toBeUndefined();
      store.getState().redo(); expect(cell().growth).toBe(3);
      store.getState().set({ terrainPreset: "paint", terrainType: "dirt" });
      store.getState().applyTerrain(["0,0"]);
      expect(cell().vegetation).toBeUndefined(); expect(cell().growth).toBeUndefined(); expect(cell().height).toBe(2);
   });
   it("keeps partial harvest distinct from uniformly shrinking the crop", () => {
      const cell = createModularTile("wheat", 0, 3);
      const plants = vegetationPlacements({ tiles: 1, tileType: () => "dirt", cellAt: () => cell });
      expect(new Set(plants.map(p => p.stage))).toEqual(new Set([1, 3]));
      expect(vegetationPlacements({ tiles: 1, tileType: () => "dirt", cellAt: () => cell })).toEqual(plants);
   });
});
