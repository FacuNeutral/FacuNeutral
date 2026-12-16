import { useLayoutEffect, useMemo, useRef } from "react";
import { BufferGeometry, Color, Float32BufferAttribute, InstancedMesh, Object3D, Vector3 } from "three";
import { DEFAULT_PATH_STONES } from "../../data/scenarioSchema";
import { paintedStoneMaterial } from "../../shared/paintedStoneMaterial";
import type { TerrainProps } from "./Terrain";
import { cellSurfaceHeight } from "./terrainSurface";
import { TILE_SIZE } from "./terrain.types";
import { bankGrassGeometry, bankGrassMaterial } from "../../objects/environmental/grass-tuft/bankGrass";

const stoneMaterial = paintedStoneMaterial(0.88);

/** A small flattened pebble with an uneven bevel and a worn crown. */
function createPebbleGeometry() {
   const positions: number[] = [], colors: number[] = [];
   const noise = (n: number) => { const value = Math.sin(83 * 73.7 + n * 127.1) * 43758.5453; return value - Math.floor(value); };
   const outline = Array.from({ length: 8 }, (_, i) => {
      const angle = i * Math.PI / 4, radius = 0.42 + noise(i + 91) * 0.11;
      return [Math.cos(angle) * radius, Math.sin(angle) * radius];
   });
   const rings = [[-0.38, 0.78], [0.04, 1], [0.26, 0.7]].map(([height, scale], ring) => outline.map(([x, z], i) =>
      new Vector3(x * scale + (noise(i + 31) - 0.5) * 0.08, height + (noise(ring * 8 + i + 71) - 0.5) * 0.05, z * scale + (noise(i + 47) - 0.5) * 0.08)));
   const face = (a: Vector3, b: Vector3, c: Vector3, index: number) => {
      const normal = b.clone().sub(a).cross(c.clone().sub(a));
      if (normal.dot(a.clone().add(b).add(c)) < 0) [b, c] = [c, b];
      const base = new Color("#b2aaa0").lerp(new Color("#baa48d"), 0.35).multiplyScalar(0.95 + noise(index + 211) * 0.1);
      for (const point of [a, b, c]) {
         positions.push(point.x, point.y, point.z);
         const color = base.clone().lerp(new Color("#ddd0b8"), Math.max(0, point.y + 0.12) * 0.22).multiplyScalar(0.92 + point.y * 0.12);
         colors.push(color.r, color.g, color.b);
      }
   };
   for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 8; i++) {
      const next = (i + 1) % 8;
      face(rings[ring][i], rings[ring][next], rings[ring + 1][next], ring * 8 + i);
      face(rings[ring][i], rings[ring + 1][next], rings[ring + 1][i], ring * 8 + i);
   }
   const crown = new Vector3(0, 0.27, 0);
   for (let i = 0; i < 8; i++) face(rings[2][i], rings[2][(i + 1) % 8], crown, i + 24);
   const geometry = new BufferGeometry();
   geometry.name = "small-path-pebble-low-poly";
   geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
   geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
   geometry.computeVertexNormals();
   geometry.computeBoundingSphere();
   return geometry;
}

const pebbleGeometry = createPebbleGeometry();
type Pebble = { x: number; y: number; z: number; angle: number; size: number; tone: number };
type Plant = { x: number; y: number; z: number; angle: number; size: number };

const hash = (seed: number, x: number, z: number, row: number, col: number, salt = 0) => {
   const value = Math.sin((x + seed) * 127.1 + (z - seed) * 311 + row * 73 + col * 43 + salt * 19) * 43758.5453;
   return value - Math.floor(value);
};

/** Random-looking path stones stay deterministic per tile and scenario seed. */
export default function StonePaving({ tiles, cellAt, heightAt, tileType, includeCell, seed = 1, pathStones = DEFAULT_PATH_STONES }: TerrainProps) {
   const stonesRef = useRef<InstancedMesh>(null);
   const grassRef = useRef<InstancedMesh>(null);
   const { stones, plants } = useMemo(() => {
      const stoneResult: Pebble[] = [], plantResult: Plant[] = [];
      const start = -Math.floor(tiles / 2);
      for (let z = start; z < start + tiles; z++) for (let x = start; x < start + tiles; x++) {
         const cell = cellAt?.(x, z);
         if (cell?.present === false || (includeCell && !includeCell(x, z))) continue;
         const solidStone = tileType(x, z) === "stone";
         if (!solidStone && !cell?.path?.some(value => value > 0.7)) continue;
         const cellHeight = heightAt?.(x, z) ?? 0;
         const validPoint = (u: number, v: number) => {
            if (u < 0.025 || u > 0.975 || v < 0.025 || v > 0.975) return false;
            if (!solidStone && (cell?.path?.[Math.round(v * 4) * 5 + Math.round(u * 4)] ?? 0) < 0.7) return false;
            const y = cellSurfaceHeight(cell, u, v, cellHeight);
            if (cell?.waterLevel !== undefined && y < cell.waterLevel + 0.1) return false;
            return ![[-0.012, -0.012], [0.012, -0.012], [-0.012, 0.012], [0.012, 0.012]].some(([du, dv]) =>
               Math.abs(cellSurfaceHeight(cell, u + du, v + dv, cellHeight) - y) > 0.025 ||
               (!solidStone && (cell?.path?.[Math.round((v + dv) * 4) * 5 + Math.round((u + du) * 4)] ?? 0) < 0.7));
         };
         for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) {
            const roll = hash(seed, x, z, row, col);
            if (roll > pathStones.density) continue;
            const u = (col + 0.5 + (hash(seed, x, z, row, col, 1) - 0.5) * 0.7) / 4;
            const v = (row + 0.5 + (hash(seed, x, z, row, col, 2) - 0.5) * 0.7) / 4;
            if (!validPoint(u, v)) continue;
            const groupRoll = hash(seed, x, z, row, col, 3);
            const count = groupRoll < pathStones.clusterChance ? 2 + Math.floor(hash(seed, x, z, row, col, 4) * 2) : 1;
            const centerY = cellSurfaceHeight(cell, u, v, cellHeight);
            const firstPlantIndex = stoneResult.length;
            for (let i = 0; i < count; i++) {
               const direction = hash(seed, x, z, row, col, 5 + i) * Math.PI * 2;
               const radius = i === 0 ? 0 : 0.045 + hash(seed, x, z, row, col, 8 + i) * 0.045;
               const stoneU = u + Math.cos(direction) * radius;
               const stoneV = v + Math.sin(direction) * radius;
               if (!validPoint(stoneU, stoneV)) continue;
               const y = cellSurfaceHeight(cell, stoneU, stoneV, cellHeight);
               stoneResult.push({ x: (x + stoneU - 0.5) * TILE_SIZE, y: y + 0.008, z: (z + stoneV - 0.5) * TILE_SIZE,
                  angle: (hash(seed, x, z, row, col, 11 + i) - 0.5) * Math.PI, size: 0.13 + hash(seed, x, z, row, col, 14 + i) * 0.055, tone: hash(seed, x, z, row, col, 17 + i) });
            }
            if (stoneResult.length === firstPlantIndex || hash(seed, x, z, row, col, 22) > pathStones.plantChance) continue;
            const plantAngle = hash(seed, x, z, row, col, 24) * Math.PI * 2;
            const plantU = u + Math.cos(plantAngle) * 0.095;
            const plantV = v + Math.sin(plantAngle) * 0.095;
            if (!validPoint(plantU, plantV)) continue;
            plantResult.push({ x: (x + plantU - 0.5) * TILE_SIZE, y: cellSurfaceHeight(cell, plantU, plantV, cellHeight) + 0.009,
               z: (z + plantV - 0.5) * TILE_SIZE, angle: plantAngle, size: 0.25 + hash(seed, x, z, row, col, 25) * 0.08 });
         }
      }
      return { stones: stoneResult, plants: plantResult };
   }, [tiles, cellAt, heightAt, tileType, includeCell, seed, pathStones]);

   useLayoutEffect(() => {
      const mesh = stonesRef.current;
      if (!mesh) return;
      const transform = new Object3D(), color = new Color();
      stones.forEach((stone, index) => {
         transform.position.set(stone.x, stone.y, stone.z);
         transform.rotation.y = stone.angle;
         transform.scale.set(stone.size, stone.size * 0.42, stone.size * 0.92);
         transform.updateMatrix();
         mesh.setMatrixAt(index, transform.matrix);
         color.set("#89929f").lerp(new Color("#aaa69f"), stone.tone).multiplyScalar(1.2);
         mesh.setColorAt(index, color);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
   }, [stones]);

   useLayoutEffect(() => {
      const grass = grassRef.current;
      if (!grass) return;
      const transform = new Object3D();
      plants.forEach((plant, index) => {
         transform.position.set(plant.x, plant.y, plant.z);
         transform.rotation.y = plant.angle;
         transform.scale.set(plant.size, plant.size, plant.size);
         transform.updateMatrix();
         grass.setMatrixAt(index, transform.matrix);
      });
      grass.instanceMatrix.needsUpdate = true;
      grass.computeBoundingSphere();
   }, [plants]);

   return <group name="stone-paving">
      <instancedMesh name="small-path-stones" key={`stones-${stones.length}`} ref={stonesRef}
         args={[pebbleGeometry, stoneMaterial, stones.length]} dispose={null} castShadow={false} receiveShadow={false} />
      <instancedMesh name="path-stone-grass" key={`grass-${plants.length}`} ref={grassRef}
         args={[bankGrassGeometry, bankGrassMaterial, plants.length]} dispose={null} castShadow={false} receiveShadow={false} />
   </group>;
}
