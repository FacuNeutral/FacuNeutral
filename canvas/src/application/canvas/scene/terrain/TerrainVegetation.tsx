import { useCanvasDebug } from "../../development/debug/debugOptions";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { InstancedMesh, Object3D } from "three";
import { vegetationModel } from "../../objects/environmental/terrain-vegetation/vegetationModel";
import VegetationInstances from "../../shared/VegetationInstances";
import { TERRAIN_PLANT_WIND_SCALE } from "../../environment/weather/windMode";
import { vegetationPlacements, type VegetationPlacement } from "./vegetationPlacements";
import type { TerrainProps } from "./Terrain";

function PlantBatch({ placements }: { placements: VegetationPlacement[] }) {
   const ref = useRef<InstancedMesh>(null);
   const { type, stage } = placements[0];
   const model = vegetationModel(type, stage);
   const capacity = 2 ** Math.ceil(Math.log2(Math.max(1, placements.length)));
   useEffect(() => {
      const mesh = ref.current;
      // Instance buffers belong to this batch; cached geometry/material do not.
      return () => mesh?.dispose();
   }, [capacity]);
   useLayoutEffect(() => {
      const mesh = ref.current;
      if (!mesh) return;
      const transform = new Object3D();
      placements.forEach((plant, i) => {
         transform.position.set(...plant.position); transform.rotation.set(0, plant.rotationY, 0);
         transform.scale.setScalar(plant.scale); transform.updateMatrix(); mesh.setMatrixAt(i, transform.matrix);
      });
      mesh.count = placements.length; mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingBox(); mesh.computeBoundingSphere();
   }, [placements]);
   return <instancedMesh key={capacity} ref={ref} name={`vegetation-${type}-${stage}`} args={[model.geometry, model.material, capacity]} dispose={null} castShadow={false} receiveShadow={false} raycast={() => null} />;
}

function SwayingBatch({ placements }: { placements: VegetationPlacement[] }) {
   const { type, stage } = placements[0];
   const model = vegetationModel(type, stage);
   const entries = useMemo(() => placements.map((plant, i) => ({ id: `${type}-${stage}-${i}`, position: plant.position, rotationY: plant.rotationY, scale: plant.scale })), [placements, type, stage]);
   return <VegetationInstances name={`vegetation-${type}-${stage}`} geometry={model.geometry} material={model.material} placements={entries} windScale={TERRAIN_PLANT_WIND_SCALE} breezeScale={0.5} interactive={false} />;
}

export default function TerrainVegetation({ tiles, cellAt, heightAt, tileType, includeCell, relief, seed, prebuiltPlacements }: TerrainProps & { prebuiltPlacements?: VegetationPlacement[] }) {
   const debug = useCanvasDebug();
   const batches = useMemo(() => {
      const groups = new Map<string, VegetationPlacement[]>();
      for (const plant of prebuiltPlacements ?? vegetationPlacements({ tiles, cellAt, heightAt, tileType, includeCell, relief, seed })) {
         const key = `${plant.type}-${plant.stage}`, list = groups.get(key) ?? [];
         list.push(plant); groups.set(key, list);
      }
      return [...groups.entries()];
   }, [tiles, cellAt, heightAt, tileType, includeCell, relief, seed, prebuiltPlacements]);
   // Ground grass belongs to the terrain and never sways.
   if (debug?.hiddenLayers.includes("environment")) return null;
   return <group name="terrain-vegetation">{batches.filter(([, placements]) => !debug?.hiddenGroups.includes(`terrain:${placements[0].type}`)).map(([key, placements]) => placements[0].type === "tall-grass"
      ? <PlantBatch key={key} placements={placements} />
      : <SwayingBatch key={key} placements={placements} />)}</group>;
}
