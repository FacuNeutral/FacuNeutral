import { useLayoutEffect, useMemo, useRef } from "react";
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, InstancedMesh, MeshStandardMaterial, Object3D } from "three";
import type { Scenario } from "../../data/scenarioSchema";
import { CLIFF_ROCK_GEOMETRIES } from "./cliffRockGeometry";
import { scenarioSurface } from "./terrainSurface";
import { TILE_SIZE } from "./terrain.types";
import { sceneBounds } from "./sceneBounds";

const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });
type Boulder = { position: [number, number, number]; size: [number, number, number]; angle: number };
const tuftMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 1, side: DoubleSide });
const tuftGeometry = new BufferGeometry();
const blades: number[] = [], bladeColors: number[] = [];
for (let blade = 0; blade < 9; blade++) {
   const angle = blade * 2.4, dx = Math.cos(angle), dz = Math.sin(angle);
   const height = 0.22 + (blade % 3) * 0.07;
   blades.push(dx * 0.1 - dz * 0.024, 0, dz * 0.1 + dx * 0.024,
      dx * 0.1 + dz * 0.024, 0, dz * 0.1 - dx * 0.024,
      dx * 0.24, height, dz * 0.24);
   for (const color of ["#47732a", "#47732a", blade % 2 ? "#7fa72e" : "#a0bc3b"]) {
      const tint = new Color(color);
      bladeColors.push(tint.r, tint.g, tint.b);
   }
}
tuftGeometry.setAttribute("position", new Float32BufferAttribute(blades, 3));
tuftGeometry.setAttribute("color", new Float32BufferAttribute(bladeColors, 3));
tuftGeometry.computeVertexNormals();

/** Small clumps emerge beside selected boulders, anchored to dry ground. */
function BorderTufts({ scene, rocks }: { scene: Scenario; rocks: Boulder[] }) {
   const ref = useRef<InstancedMesh>(null);
   const tufts = useMemo(() => {
      const b = sceneBounds(scene);
      const min = (b.minX - 0.5) * TILE_SIZE + 0.18, max = (b.maxX + 0.5) * TILE_SIZE - 0.18;
      const minZ = (b.minZ - 0.5) * TILE_SIZE + 0.18, maxZ = (b.maxZ + 0.5) * TILE_SIZE - 0.18;
      return rocks.flatMap((rock, index) => {
         if (index % 5 !== 2) return [];
         const x = Math.max(min, Math.min(max, rock.position[0] + Math.cos(rock.angle) * 0.58));
         const z = Math.max(minZ, Math.min(maxZ, rock.position[2] + Math.sin(rock.angle) * 0.58));
         const ground = scenarioSurface(scene, x, z);
         return ground.present && ground.supportsObjects ? [{ x, z, y: ground.height + 0.015, angle: rock.angle }] : [];
      });
   }, [scene, rocks]);
   useLayoutEffect(() => {
      const mesh = ref.current;
      if (!mesh) return;
      const transform = new Object3D();
      tufts.forEach((tuft, index) => {
         transform.position.set(tuft.x, tuft.y, tuft.z);
         transform.rotation.y = tuft.angle;
         transform.scale.setScalar(1 + (index % 3) * 0.12);
         transform.updateMatrix();
         mesh.setMatrixAt(index, transform.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
   }, [tufts]);
   return <instancedMesh name="border-grass-tufts" key={tufts.length} ref={ref} args={[tuftGeometry, tuftMaterial, tufts.length]} castShadow receiveShadow />;
}

/** Full-size boulders frame dry land; the exposed water perimeter stays open. */
export function perimeterBoulders(scene: Scenario): Boulder[] {
   const b = sceneBounds(scene);
   const minX = (b.minX - 0.5) * TILE_SIZE, maxX = (b.maxX + 0.5) * TILE_SIZE, minZ = (b.minZ - 0.5) * TILE_SIZE, maxZ = (b.maxZ + 0.5) * TILE_SIZE;
   const rocks: Boulder[] = [];
   for (let side = 0; side < 4; side++) {
      const from = side === 0 || side === 3 ? b.minX : b.minZ, count = (side === 0 || side === 3 ? b.maxX - b.minX : b.maxZ - b.minZ) + 1;
      for (let i = 0; i < count; i++) {
      const along = (from + i) * TILE_SIZE;
      const x = side === 0 || side === 3 ? along : side === 1 ? minX + 0.2 : maxX - 0.2;
      const z = side === 0 ? minZ + 0.2 : side === 3 ? maxZ - 0.2 : along;
      const surface = scenarioSurface(scene, x, z);
      if (!surface.present || (surface.waterLevel !== undefined && !surface.supportsObjects)) continue;
      const noise = 0.5 + 0.5 * Math.sin(i * 31 + side * 17);
      const height = 0.65 + noise * 0.3;
      const base = Math.max(surface.height, surface.waterLevel ?? surface.height);
      rocks.push({ position: [x, base + height * 0.35, z],
         size: [1.25 + noise * 0.3, height, 1.05 + noise * 0.35], angle: i * 0.7 + side });
      }
   }
   return rocks;
}

function Batch({ rocks, variant }: { rocks: Boulder[]; variant: number }) {
   const ref = useRef<InstancedMesh>(null);
   useLayoutEffect(() => {
      const mesh = ref.current;
      if (!mesh) return;
      const transform = new Object3D(), color = new Color();
      rocks.forEach((rock, i) => {
         transform.position.set(...rock.position);
         transform.scale.set(...rock.size);
         transform.rotation.set(0, rock.angle, 0);
         transform.updateMatrix();
         mesh.setMatrixAt(i, transform.matrix);
         mesh.setColorAt(i, color.setScalar(0.94 + (i % 3) * 0.04));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
   }, [rocks]);
   return <instancedMesh key={rocks.length} ref={ref} args={[CLIFF_ROCK_GEOMETRIES[variant], material, rocks.length]} castShadow receiveShadow />;
}

export default function TerrainStoneBorder({ scene }: { scene: Scenario }) {
   const rocks = useMemo(() => perimeterBoulders(scene), [scene]);
   const batches = useMemo(() => {
      return CLIFF_ROCK_GEOMETRIES.map((_, variant) => rocks.filter((_, index) => index % CLIFF_ROCK_GEOMETRIES.length === variant));
   }, [rocks]);
   return <group name="terrain-stone-border">
      {batches.map((batch, variant) => <Batch key={variant} rocks={batch} variant={variant} />)}
      <BorderTufts scene={scene} rocks={rocks} />
   </group>;
}
