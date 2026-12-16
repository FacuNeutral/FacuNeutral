import type { ComponentProps } from "react";
import { useCanvasDebug } from "../../development/debug/debugOptions";
import { useLayoutEffect, useMemo, useRef } from "react";
import { Color, InstancedMesh, Object3D } from "three";
import { paintedStoneMaterial } from "../../shared/paintedStoneMaterial";
import { perimeterGrassGeometry as tuftGeometry, bankGrassMaterial as tuftMaterial } from "../../objects/environmental/grass-tuft/bankGrass";
import type { Scenario } from "../../data/scenarioSchema";
import { PERIMETER_ROCK_GEOMETRIES } from "./cliffRockGeometry";
import { scenarioSurface } from "./terrainSurface";
import { TILE_SIZE } from "./terrain.types";
import { sceneBounds } from "./sceneBounds";

const material = paintedStoneMaterial();
type Boulder = { position: [number, number, number]; size: [number, number, number]; angle: number };

/** Small clumps emerge beside selected boulders, anchored to dry ground. */
function BorderTufts({ scene, rocks }: { scene: Scenario; rocks: Boulder[] }) {
   const ref = useRef<InstancedMesh>(null);
   const tufts = useMemo(() => {
      const b = sceneBounds(scene);
      const min = (b.minX - 0.5) * TILE_SIZE + 0.18, max = (b.maxX + 0.5) * TILE_SIZE - 0.18;
      const minZ = (b.minZ - 0.5) * TILE_SIZE + 0.18, maxZ = (b.maxZ + 0.5) * TILE_SIZE - 0.18;
      return rocks.flatMap((rock, index) => {
         if (index % 3 === 0) return [];
         const edgeX = Math.min(Math.abs(rock.position[0] - min), Math.abs(rock.position[0] - max));
         const edgeZ = Math.min(Math.abs(rock.position[2] - minZ), Math.abs(rock.position[2] - maxZ));
         const inwardX = Math.sign((min + max) / 2 - rock.position[0]);
         const inwardZ = Math.sign((minZ + maxZ) / 2 - rock.position[2]);
         const next = rocks.find(other => other !== rock && (edgeX < edgeZ
            ? Math.abs(other.position[0] - rock.position[0]) < 0.05 && other.position[2] > rock.position[2] && other.position[2] - rock.position[2] < TILE_SIZE * 1.1
            : Math.abs(other.position[2] - rock.position[2]) < 0.05 && other.position[0] > rock.position[0] && other.position[0] - rock.position[0] < TILE_SIZE * 1.1));
         if (!next) return [];
         // Root the clump in the seam between neighbours, never through a rock's crown.
         const x = Math.max(min, Math.min(max, (rock.position[0] + next.position[0]) / 2 + (edgeX < edgeZ ? inwardX * 0.24 : 0)));
         const z = Math.max(minZ, Math.min(maxZ, (rock.position[2] + next.position[2]) / 2 + (edgeZ <= edgeX ? inwardZ * 0.24 : 0)));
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
         const width = 1.4 + (index % 3) * 0.2;
         transform.scale.set(width, 1.6 + (index % 3) * 0.25, width);
         transform.updateMatrix();
         mesh.setMatrixAt(index, transform.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
   }, [tufts]);
   return <instancedMesh name="border-grass-tufts" key={tufts.length} ref={ref} args={[tuftGeometry, tuftMaterial, tufts.length]} castShadow={false} receiveShadow={false} />;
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
      if (scene.terrainCells?.[`${Math.round(x / TILE_SIZE)},${Math.round(z / TILE_SIZE)}`]?.perimeterRocks === false) continue;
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
         const tone = 0.5 + 0.5 * Math.sin(rock.position[0] * 13.7 + rock.position[2] * 31.1);
         mesh.setColorAt(i, color.set("#edf0f3").lerp(new Color("#f2e8dc"), tone));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
   }, [rocks]);
   return <instancedMesh key={rocks.length} ref={ref} args={[PERIMETER_ROCK_GEOMETRIES[variant], material, rocks.length]} castShadow={false} receiveShadow={false} />;
}

function TerrainStoneBorderContent({ scene }: { scene: Scenario }) {
   const rocks = useMemo(() => perimeterBoulders(scene), [scene]);
   const batches = useMemo(() => {
      return PERIMETER_ROCK_GEOMETRIES.map((_, variant) => rocks.filter((_, index) => index % PERIMETER_ROCK_GEOMETRIES.length === variant));
   }, [rocks]);
   return <group name="terrain-stone-border">
      {batches.map((batch, variant) => <Batch key={variant} rocks={batch} variant={variant} />)}
      <BorderTufts scene={scene} rocks={rocks} />
   </group>;
}

export default function TerrainStoneBorder(props: ComponentProps<typeof TerrainStoneBorderContent>) {
   const debug = useCanvasDebug();
   return (!debug?.hideBorders && !debug?.hiddenLayers.includes("environment")) ? <TerrainStoneBorderContent {...props} /> : null;
}
