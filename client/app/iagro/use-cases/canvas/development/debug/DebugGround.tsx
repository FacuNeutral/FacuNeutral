import { useEffect, useMemo } from "react";
import { BufferGeometry, Float32BufferAttribute } from "three";
import type { Scenario } from "../../data/scenarioSchema";
import { scenarioSurface } from "../../scene/terrain/terrainSurface";
import { sceneBounds } from "../../scene/terrain/sceneBounds";
import { TILE_SIZE } from "../../scene/terrain/terrain.types";

/** Texture-free diagnostic surface; the authored terrain remains untouched. */
export default function DebugGround({ scene, includeWater, waterOnly = false }: { scene: Scenario; includeWater: boolean; waterOnly?: boolean }) {
   const geometry = useMemo(() => {
      const positions: number[] = [], bounds = sceneBounds(scene);
      for (let z = bounds.minZ; z <= bounds.maxZ; z++) for (let x = bounds.minX; x <= bounds.maxX; x++) {
         const center = scenarioSurface(scene, x * TILE_SIZE, z * TILE_SIZE);
         if (!center.present || (waterOnly && center.waterLevel === undefined)) continue;
         for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++) {
            const points = [[u, v], [u, v + 1], [u + 1, v], [u + 1, v], [u, v + 1], [u + 1, v + 1]].map(([a, b]) => {
               const px = (x - 0.5 + a / 4) * TILE_SIZE, pz = (z - 0.5 + b / 4) * TILE_SIZE;
               // Sample inside this cell, including its outer edge.
               const surface = scenarioSurface(scene, px + (a === 4 ? -0.00001 : 0.00001), pz + (b === 4 ? -0.00001 : 0.00001));
               return [px, includeWater ? Math.max(surface.height, surface.waterLevel ?? surface.height) : surface.height, pz];
            });
            if (!includeWater && center.waterLevel !== undefined && points.some(point => point[1] < center.waterLevel!)) continue;
            positions.push(...points.flat());
         }
      }
      const result = new BufferGeometry();
      result.setAttribute("position", new Float32BufferAttribute(positions, 3)); result.computeVertexNormals();
      return result;
   }, [scene, includeWater, waterOnly]);
   useEffect(() => () => geometry.dispose(), [geometry]);
   return <mesh name="debug-solid-green-ground" geometry={geometry} receiveShadow>
      <meshStandardMaterial color="#579447" roughness={1} />
   </mesh>;
}
