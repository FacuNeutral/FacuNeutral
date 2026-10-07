import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { InstancedMesh, Object3D } from "three";
import { vegetationModel } from "../../objects/environmental/terrain-vegetation/vegetationModel";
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
   return <instancedMesh key={capacity} ref={ref} name={`vegetation-${type}-${stage}`} args={[model.geometry, model.material, capacity]} dispose={null} castShadow receiveShadow raycast={() => null} />;
}

export default function TerrainVegetation({ tiles, cellAt, heightAt, tileType, includeCell, relief, seed }: TerrainProps) {
   const batches = useMemo(() => {
      const groups = new Map<string, VegetationPlacement[]>();
      for (const plant of vegetationPlacements({ tiles, cellAt, heightAt, tileType, includeCell, relief, seed })) {
         const key = `${plant.type}-${plant.stage}`, list = groups.get(key) ?? [];
         list.push(plant); groups.set(key, list);
      }
      return [...groups.entries()];
   }, [tiles, cellAt, heightAt, tileType, includeCell, relief, seed]);
   return <group name="terrain-vegetation">{batches.map(([key, placements]) => <PlantBatch key={key} placements={placements} />)}</group>;
}
