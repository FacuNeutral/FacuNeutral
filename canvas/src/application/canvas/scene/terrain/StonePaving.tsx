import { useLayoutEffect, useMemo, useRef } from "react";
import { Color, InstancedMesh, Object3D } from "three";
import { paintedStoneMaterial } from "../../shared/paintedStoneMaterial";
import type { TerrainProps } from "./Terrain";
import { cellSurfaceHeight } from "./terrainSurface";
import { TILE_SIZE } from "./terrain.types";
import { createCliffRockGeometry } from "./cliffRockGeometry";
import { bankGrassGeometry, bankGrassMaterial } from "../../objects/environmental/grass-tuft/bankGrass";

const material = paintedStoneMaterial(0.88);
const pavingGeometry = createCliffRockGeometry(83, "cobble");

/** Shallow worn stones catch actual sunlight; the authored map remains visible in the joints. */
export default function StonePaving({ tiles, cellAt, heightAt, tileType, includeCell }: TerrainProps) {
   const ref = useRef<InstancedMesh>(null);
   const grassRef = useRef<InstancedMesh>(null);
   const stones = useMemo(() => {
      const result: { x: number; y: number; z: number; angle: number; size: number; tone: number }[] = [];
      const start = -Math.floor(tiles / 2);
      for (let z = start; z < start + tiles; z++) for (let x = start; x < start + tiles; x++) {
         const cell = cellAt?.(x, z);
         if (cell?.present === false || (includeCell && !includeCell(x, z))) continue;
         const stone = tileType(x, z) === "stone";
         if (!stone && !cell?.path?.some(v => v > 0.7)) continue;
         for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) {
            const n = Math.sin(x * 127 + z * 311 + row * 73 + col * 43) * 43758.5453;
            const random = n - Math.floor(n);
            const stagger = col > 0 && col < 3 ? (row % 2 ? 0.22 : -0.15) : 0;
            const u = (col + 0.5 + stagger + (random - 0.5) * 0.25) / 4;
            const v = (row + 0.5 + Math.sin(n) * 0.07) / 4;
            const coverage = cell?.path?.[Math.round(v * 4) * 5 + Math.round(u * 4)] ?? 0;
            if (!stone && coverage < 0.9) continue;
            const y = cellSurfaceHeight(cell, u, v, heightAt?.(x, z) ?? 0);
            if (cell?.waterLevel !== undefined && y < cell.waterLevel + 0.1) continue;
            // Avoid bridging terrain steps or a painted path's soft edge.
            if ([[-0.1, -0.1], [0.1, -0.1], [-0.1, 0.1], [0.1, 0.1]].some(([du, dv]) =>
               Math.abs(cellSurfaceHeight(cell, u + du, v + dv, heightAt?.(x, z) ?? 0) - y) > 0.025 ||
               (!stone && (cell?.path?.[Math.round((v + dv) * 4) * 5 + Math.round((u + du) * 4)] ?? 0) < 0.7))) continue;
            result.push({ x: (x + u - 0.5) * TILE_SIZE, y: y + 0.023, z: (z + v - 0.5) * TILE_SIZE,
               angle: (random - 0.5) * 1.8, size: 0.31 + random * 0.045, tone: random });
         }
      }
      return result;
   }, [tiles, cellAt, heightAt, tileType, includeCell]);
   const sprouts = useMemo(() => stones.filter(s => {
      const hash = Math.sin(s.x * 73.13 + s.z * 191.7) * 43758.5453;
      return hash - Math.floor(hash) < 0.018;
   }), [stones]);
   useLayoutEffect(() => {
      const mesh = grassRef.current;
      if (!mesh) return;
      const transform = new Object3D();
      sprouts.forEach((s, i) => {
         const angle = s.angle + Math.PI / 2;
         transform.position.set(s.x + Math.cos(angle) * s.size * 0.52, s.y + 0.006,
            s.z + Math.sin(angle) * s.size * 0.52);
         transform.rotation.y = angle;
         transform.scale.set(0.18, 0.25 + s.tone * 0.08, 0.18);
         transform.updateMatrix();
         mesh.setMatrixAt(i, transform.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
   }, [sprouts]);
   useLayoutEffect(() => {
      if (!ref.current) return;
      const o = new Object3D(), color = new Color();
      stones.forEach((s, i) => {
         o.position.set(s.x, s.y, s.z); o.rotation.y = s.angle; o.scale.set(s.size, 0.065, s.size * 0.92);
         o.updateMatrix(); ref.current!.setMatrixAt(i, o.matrix);
         color.set("#89929f").lerp(new Color("#aaa69f"), s.tone);
         ref.current!.setColorAt(i, color);
      });
      ref.current.instanceMatrix.needsUpdate = true;
      if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
      ref.current.computeBoundingSphere();
   }, [stones]);
   return <group name="stone-paving">
      <instancedMesh name="worn-stone-paving" key={stones.length} ref={ref}
         args={[pavingGeometry, material, stones.length]} dispose={null} castShadow={false} receiveShadow={false} />
      <instancedMesh name="sparse-paving-sprouts" key={`sprouts-${sprouts.length}`} ref={grassRef}
         args={[bankGrassGeometry, bankGrassMaterial, sprouts.length]} dispose={null} castShadow={false} receiveShadow={false} />
   </group>;
}
