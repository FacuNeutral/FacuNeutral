import { expect, it } from "vitest";
import type { Scenario } from "../../data/scenarioSchema";
import { buildTerrain } from "./buildTerrain";
import { sceneTerrainInputs } from "./sceneTerrainInputs";
import { decodeTerrainPackage, encodeTerrainPackage, terrainPackageKey } from "./terrainPackage";
import { vegetationPlacements } from "./vegetationPlacements";

const scene: Scenario = {
   id: "testing", name: "Terrain package", ground: "grass", hour: 12, tiles: 4,
   terrainStyle: "illustrated", objects: [],
   terrainCells: { "0,0": { type: "dirt", height: 0.5, vegetation: "tomatoes" }, "1,1": { waterLevel: 0.3 } },
};

it("restores the terrain buffers, rock placements and vegetation produced by live generation", () => {
   const { terrain: inputs } = sceneTerrainInputs(scene, scene, scene);
   const terrain = buildTerrain(inputs), plants = vegetationPlacements(inputs);
   const restored = decodeTerrainPackage(Uint8Array.from(encodeTerrainPackage({ terrain, plants })).buffer);
   expect(restored.plants).toEqual(plants);
   expect(restored.terrain.blocks).toEqual(terrain.blocks);
   expect(restored.terrain.rocks).toEqual(terrain.rocks);
   for (const [index, surface] of terrain.surfaces.entries()) {
      for (const [name, attribute] of Object.entries(surface.attributes)) {
         const restoredAttribute = restored.terrain.surfaces[index].getAttribute(name);
         expect(restoredAttribute.itemSize).toBe(attribute.itemSize);
         expect(restoredAttribute.array).toEqual(attribute.array);
      }
   }
});

it("reuses the package for lighting changes and invalidates it for terrain edits or a different render area", () => {
   const key = terrainPackageKey(scene, scene);
   expect(terrainPackageKey({ ...scene, hour: 19 }, scene)).toBe(key);
   expect(terrainPackageKey({ ...scene, gap: 0.05 }, scene)).not.toBe(key);
   expect(terrainPackageKey(scene, { ...scene, bounds: { minX: 0, maxX: 1, minZ: 0, maxZ: 1 } })).not.toBe(key);
});
