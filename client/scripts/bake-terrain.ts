import { databaseSchema } from "../app/iagro/use-cases/canvas/data/scenarioSchema";
import { corralGroundScene, corralLayouts } from "../app/iagro/use-cases/canvas/scene/assemblies/corralLayout";
import { functionalBounds, protectedBounds } from "../app/iagro/use-cases/canvas/scene/optimization";
import { buildTerrain } from "../app/iagro/use-cases/canvas/scene/terrain/buildTerrain";
import { sceneTerrainInputs } from "../app/iagro/use-cases/canvas/scene/terrain/sceneTerrainInputs";
import { encodeTerrainPackage, terrainPackageKey } from "../app/iagro/use-cases/canvas/scene/terrain/terrainPackage";
import { vegetationPlacements } from "../app/iagro/use-cases/canvas/scene/terrain/vegetationPlacements";

/** Return deferred work so a matching package can be reused across builds. */
export function terrainBakes(value: unknown) {
   const bakes = new Map<string, () => Uint8Array>();
   for (const scene of databaseSchema.parse(value).scenarios) {
      const support = corralGroundScene(scene, corralLayouts(scene, scene.objects));
      for (const bounds of [scene.bounds, protectedBounds(scene), functionalBounds(scene)]) {
         const rendered = { tiles: scene.tiles, bounds };
         const { terrain, isRiverCell, hasRiverCells } = sceneTerrainInputs(scene, support, rendered);
         if (scene.terrainStyle !== "illustrated" && !hasRiverCells) continue;
         const inputs = { ...terrain, includeCell: scene.terrainStyle === "illustrated" ? undefined : isRiverCell };
         const key = terrainPackageKey(scene, rendered);
         if (!bakes.has(key)) bakes.set(key, () => encodeTerrainPackage({ terrain: buildTerrain(inputs), plants: vegetationPlacements(inputs) }));
      }
   }
   return bakes;
}
