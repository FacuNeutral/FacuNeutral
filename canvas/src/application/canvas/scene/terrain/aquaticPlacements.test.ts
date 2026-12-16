import { describe, expect, it } from "vitest";
import type { TerrainCell } from "../../data/scenarioSchema";
import { aquaticPlacements } from "./aquaticPlacements";
import { frogPose, jumpingFishPose } from "../../objects/environmental/aquatic-wildlife/aquaticMotion";
import { createMiniLake } from "./modularTilePresets";
import { createScenarioDatabase } from "../../data/createScenarioDatabase";

describe("sparse aquatic wildlife", () => {
   const water: TerrainCell = { height: -0.5, waterLevel: 0 };
   const cells: Record<string, TerrainCell> = {};
   for (let x = -10; x < 10; x++) for (let z = 7; z < 10; z++) cells[`${x},${z}`] = water;
   for (const center of [-5, 3]) for (let x = center - 2; x <= center + 2; x++)
      for (let z = -4; z <= 0; z++) cells[`${x},${z}`] = water;
   const options = { tiles: 20, cellAt: (x: number, z: number) => cells[`${x},${z}`] };

   it("adds colored frogs at both river ends and one frog in each frog lagoon", () => {
      const wildlife = aquaticPlacements(options);
      expect(wildlife.frogs).toHaveLength(5);
      expect(wildlife.frogs.filter(p => p.z >= 7 * 1.5)).toHaveLength(3);
      expect(wildlife.frogs.filter(p => p.z <= 0)).toHaveLength(2);
      expect(wildlife.fish.length).toBeGreaterThan(0);
      expect(wildlife.fish.length).toBeLessThanOrEqual(11);
      expect(wildlife.fish.filter(p => p.jumping)).toHaveLength(3);
      expect(wildlife.platforms).toHaveLength(10);
      expect(wildlife.frogs.find(p => p.color === "teal")!.x).toBeLessThan(0);
      expect(wildlife.frogs.find(p => p.color === "amber")!.x).toBeGreaterThan(0);
      expect(wildlife.fish.some(p => p.swimRadius!.x > 0.75)).toBe(true);
      for (const fish of wildlife.fish) for (let i = 0; i < 100; i++) {
         const pose = jumpingFishPose(fish, i);
         for (const [dx, dz] of [[-0.23, 0], [0.23, 0], [0, -0.23], [0, 0.23]]) {
            const cell = options.cellAt(Math.floor((pose.x + dx) / 1.5 + 0.5), Math.floor((pose.z + dz) / 1.5 + 0.5));
            expect(cell?.waterLevel).toBe(0);
         }
      }
      for (const frog of wildlife.frogs) {
         expect(wildlife.platforms.some(p => p.x === frog.x && p.z === frog.z)).toBe(true);
         expect(wildlife.platforms.some(p => p.x === frog.destination!.x && p.z === frog.destination!.z)).toBe(true);
      }
      expect(aquaticPlacements(options)).toEqual(wildlife);
   });

   it("removes animals from deleted, shallow and excluded water", () => {
      for (const cell of [{ ...water, present: false }, { ...water, height: -0.1 }, undefined]) {
         expect(aquaticPlacements({ tiles: 4, cellAt: () => cell })).toEqual({ fish: [], frogs: [], platforms: [] });
      }
      expect(aquaticPlacements({ ...options, includeCell: () => false })).toEqual({ fish: [], frogs: [], platforms: [] });
   });

   it("creates empty, frog and fish lakes with persistent population metadata", () => {
      const scene = { ...createScenarioDatabase().scenarios[0], tiles: 20, terrainCells: {}, ground: "grass" as const };
      for (const population of ["empty", "frog", "fish"] as const) {
         const lake = createMiniLake(scene, 0, 0, 3, 17, population);
         const wildlife = aquaticPlacements({ tiles: 20, cellAt: (x, z) => lake[`${x},${z}`] });
         expect(lake["0,0"].waterPopulation).toBe(population);
         expect(wildlife.frogs.length).toBe(population === "frog" ? 1 : 0);
         expect(wildlife.fish.length > 0).toBe(population === "fish");
         expect(wildlife.fish.every(p => !p.jumping)).toBe(true);
      }
   });

   it("lands the frog on both platforms and keeps fish breaches above water", () => {
      const frog = { x: 0, y: 0.025, z: 0, phase: 0, destination: { x: 0.76, y: 0.025, z: 0 } };
      expect(frogPose(frog, 0).x).toBe(0);
      expect(frogPose(frog, 7.4).y).toBeCloseTo(0.405);
      expect(frogPose(frog, 7.8).x).toBeCloseTo(0.76);
      expect(frogPose(frog, 15.6).x).toBeCloseTo(0);
      const fish = { x: 0, y: -0.11, z: 0, phase: 0, jumping: true };
      expect(jumpingFishPose(fish, 7.1).y).toBeCloseTo(0.54);
      for (let t = 0; t <= 20; t += 0.02) {
         const pose = jumpingFishPose(fish, t);
         expect(Math.abs(pose.x)).toBeLessThanOrEqual(0.501);
         expect(Math.abs(pose.z)).toBeLessThanOrEqual(0.281);
      }
   });

   it("joins swimming and breaches without position, velocity or pitch jumps", () => {
      const fish = { x: 0, y: -0.11, z: 0, phase: 0, jumping: true, swimRadius: { x: 1.5, z: 0.7 } };
      const dt = 0.0001;
      for (const t of [6.2, 8, 14.2, 16]) {
         const left = jumpingFishPose(fish, t - dt), center = jumpingFishPose(fish, t), right = jumpingFishPose(fish, t + dt);
         for (const axis of ["x", "y", "z", "angle"] as const) {
            expect(Math.abs(right[axis] - left[axis])).toBeLessThan(0.001);
            expect(Math.abs((right[axis] - center[axis]) / dt - (center[axis] - left[axis]) / dt)).toBeLessThan(0.01);
         }
      }
   });
});
