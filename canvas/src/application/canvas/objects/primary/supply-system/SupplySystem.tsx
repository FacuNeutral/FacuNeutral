import { setWaterTime } from "../../../shared/waterMaterial";
import { useEffect, useMemo, useRef } from "react";
import { SceneAssetBoundary } from "../../../core/loadingContext";
import { useFrame } from "@react-three/fiber";
import { Color, CubicBezierCurve3, InstancedMesh, MathUtils, Mesh, Object3D, TubeGeometry, Vector3, type Group } from "three";
import { seededNoise } from "../primaryGeometry";
import { animatedSupplyLevel, clampSupplyLevel, SUPPLY_TANK_SCALE, SUPPLY_CONTAINER_SCALE, SUPPLY_CONTAINER_EXTENSION, WATER_VALVE, type SupplyContentState } from "./SupplySystem.types";
import { CONTAINER_WATER, KERNEL_GEOMETRY, KERNEL_MATERIAL, TANK_WATER, TANK_WATER_MATERIAL, VISOR_GEOMETRY, VISOR_MATERIAL, WATER_MATERIAL, WATER_PUDDLE_GEOMETRY,
   TANK_WOOD_GEOMETRY, TANK_VISOR_FRAME_GEOMETRY, TANK_SUPPORT_METAL_GEOMETRY, TANK_REST_OFFSET, CONTAINER_WOOD_GEOMETRY, CONTAINER_METAL_GEOMETRY, SUPPLY_METAL_MATERIAL, SUPPLY_WOOD_MATERIAL,
   SUPPLY_PIPE_GEOMETRY, SUPPLY_COLLAR_GEOMETRY, SUPPLY_TEXTURED_METAL_MATERIAL } from "./supplyGeometry";
import type { EnvironmentModelProps } from "../../../shared/environmentModel";
import SiloReservoir from "./SiloReservoir";

function kernelSamples(round: boolean) {
   const points: { x: number; y: number; z: number; seed: number }[] = [];
   const spacing = round ? 0.112 : 0.095, layers = round ? 2 : 1;
   const nx = round ? 11 : 26 + Math.floor(SUPPLY_CONTAINER_EXTENSION / spacing), nz = round ? 11 : 8;
   for (let layer = 0; layer < layers; layer++) for (let ix = 0; ix < nx; ix++) for (let iz = 0; iz < nz; iz++) {
      const seed = layer * nx * nz + ix * nz + iz + 1;
      const x = (ix - (nx - 1) / 2) * spacing + (seededNoise(seed) - 0.5) * 0.035;
      const z = (iz - (nz - 1) / 2) * spacing + (seededNoise(seed + 8) - 0.5) * 0.035;
      if (round && Math.hypot(x, z) > 0.595) continue;
      points.push({ x, z, y: 0.06 + layer * (round ? 0.098 : 0.092) + seededNoise(seed + 4) * 0.025, seed });
   }
   return points.sort((a, b) => a.y - b.y);
}
const SAMPLES = { tank: kernelSamples(true), container: kernelSamples(false) };

/** A single shallow skin covers the visor, leaving the reservoir interior hollow. */
const WINDOW_KERNELS = Array.from({ length: 16 * 7 }, (_, i) => {
   const seed = i + 4001;
   return { x: (i % 7 - 3) * 0.095 + (seededNoise(seed) - 0.5) * 0.016,
      y: 0.055 + Math.floor(i / 7) * 0.096 + seededNoise(seed + 4) * 0.012, seed };
}).sort((a, b) => a.y - b.y);

function SupplyContent({ variant = "water", level = 0.7, animation = "manual", round, readLevel }: SupplyContentState & { round: boolean }) {
   const water = useRef<Mesh>(null);
   const corn = useRef<InstancedMesh>(null);
   const residue = useRef<InstancedMesh>(null);
   const puddles = useRef<InstancedMesh>(null);
   const windowCorn = useRef<InstancedMesh>(null);
   const windowBacking = useRef<Mesh>(null);
   const elapsed = useRef(0), displayed = useRef(clampSupplyLevel(level));
   const startLevel = useRef(clampSupplyLevel(level)), previousLevel = useRef(level);
   const base = round ? 1.66 : 0.11, capacity = round ? 1.54 : 0.44;
   const samples = round ? SAMPLES.tank : SAMPLES.container;
   const surfaceHeight = samples[samples.length - 1].y + (round ? 0.078 : 0.063) * 0.7;
   const geometry = useMemo(() => (round ? TANK_WATER : CONTAINER_WATER).clone(), [round]);
   const topVertices = useMemo(() => {
      const positions = geometry.getAttribute("position");
      return Array.from({ length: positions.count }, (_, i) => i).filter((i) => positions.getY(i) === 1)
         .map(index => ({ index }));
   }, [geometry]);
   useEffect(() => () => geometry.dispose(), [geometry]);
   useEffect(() => {
      elapsed.current = 0;
      startLevel.current = previousLevel.current !== level || animation === "manual" ? clampSupplyLevel(level) : displayed.current;
      previousLevel.current = level;
   }, [level, animation, variant]);
   useEffect(() => {
      const transform = new Object3D(), color = new Color();
      samples.forEach((point, i) => {
         const radius = round ? 0.078 : 0.063;
         transform.position.set(point.x, base + point.y, point.z);
         transform.rotation.set(point.seed * 1.7, point.seed * 0.9, point.seed * 0.3);
         transform.scale.set(radius * 0.88, radius, radius * 0.72);
         transform.updateMatrix(); corn.current!.setMatrixAt(i, transform.matrix);
         color.setHSL(0.06 + seededNoise(point.seed + 10) * 0.055, 1, 0.43 + seededNoise(point.seed + 12) * 0.13);
         corn.current!.setColorAt(i, color);
      });
      corn.current!.instanceMatrix.needsUpdate = true;
      if (corn.current!.instanceColor) corn.current!.instanceColor.needsUpdate = true;
      if (windowCorn.current) {
         WINDOW_KERNELS.forEach((point, i) => {
            transform.position.set(point.x, base + point.y, 0.55);
            transform.rotation.set(point.seed * 1.7, point.seed * 0.9, point.seed * 0.3);
            transform.scale.set(0.066, 0.071, 0.048);
            transform.updateMatrix(); windowCorn.current!.setMatrixAt(i, transform.matrix);
            color.setHSL(0.06 + seededNoise(point.seed + 10) * 0.055, 1, 0.43 + seededNoise(point.seed + 12) * 0.13);
            windowCorn.current!.setColorAt(i, color);
         });
         windowCorn.current.instanceMatrix.needsUpdate = true;
         if (windowCorn.current.instanceColor) windowCorn.current.instanceColor.needsUpdate = true;
         windowCorn.current.computeBoundingSphere();
      }
      for (let i = 0; i < 18; i++) {
         const angle = i * 2.39996, radius = Math.sqrt(seededNoise(i + 42)) * 0.5;
         transform.position.set(round ? Math.cos(angle) * radius : (seededNoise(i + 19) - 0.5) * (2.3 + SUPPLY_CONTAINER_EXTENSION),
            base + 0.026, round ? Math.sin(angle) * radius : (seededNoise(i + 51) - 0.5) * 0.68);
         transform.rotation.set(i * 0.8, i * 1.3, i); transform.scale.set(0.044, 0.025, 0.039);
         transform.updateMatrix(); residue.current!.setMatrixAt(i, transform.matrix);
         residue.current!.setColorAt(i, color.setHSL(0.07 + seededNoise(i) * 0.04, 1, 0.5));
      }
      residue.current!.instanceMatrix.needsUpdate = true;
      if (residue.current!.instanceColor) residue.current!.instanceColor.needsUpdate = true;
      // Stable random sizes and positions keep the empty state from flickering.
      for (let i = 0; i < 12; i++) {
         const angle = i * 2.39996, spread = Math.sqrt(seededNoise(i + 142)) * 0.5;
         const radius = 0.025 + seededNoise(i + 173) * (round ? 0.07 : 0.06);
         transform.position.set(round ? Math.cos(angle) * spread : (seededNoise(i + 119) - 0.5) * (2.3 + SUPPLY_CONTAINER_EXTENSION),
            base + (round ? 0.054 : 0.019), round ? Math.sin(angle) * spread : (seededNoise(i + 151) - 0.5) * 0.6);
         transform.rotation.set(0, 0, 0);
         transform.scale.set(radius, 1, radius);
         transform.updateMatrix(); puddles.current!.setMatrixAt(i, transform.matrix);
      }
      puddles.current!.instanceMatrix.needsUpdate = true;
      puddles.current!.computeBoundingSphere();
      // Bounds use the entire fixed batch, so increasing count cannot get incorrectly culled.
      corn.current!.count = samples.length; corn.current!.computeBoundingSphere();
      residue.current!.computeBoundingSphere();
   }, [samples, base, round]);

   useFrame(({ clock }, delta) => {
      setWaterTime(round ? TANK_WATER_MATERIAL : WATER_MATERIAL, clock.elapsedTime);
      elapsed.current += delta;
      const target = animatedSupplyLevel(startLevel.current, animation, elapsed.current);
      displayed.current = readLevel?.() ?? MathUtils.damp(displayed.current, target, 8, delta);
      const fill = displayed.current < 0.001 ? 0 : displayed.current;
      // Start above the lower visor crossbar so no blue strip appears underneath it.
      const floorOffset = round ? 0.05 : 0.015;
      const height = Math.max(0.001, fill * (capacity - floorOffset));
      // Near empty, expose the floor instead of keeping a full-width blue sheet.
      const coverage = MathUtils.smoothstep(fill, 0, 0.16);
      water.current!.visible = variant === "water" && fill > 0;
      water.current!.position.y = base + floorOffset;
      water.current!.scale.set(Math.sqrt(coverage), height, Math.sqrt(coverage));
      puddles.current!.visible = variant === "water" && fill < 0.03;
      const positions = geometry.getAttribute("position");
      for (const { index } of topVertices) {
         const phase = positions.getX(index) * 4 + positions.getZ(index) * 7 + elapsed.current * 1.2;
         const wave = Math.sin(phase) * Math.min(0.008, height * 0.08);
         positions.setY(index, 1 + wave / height);
      }
      positions.needsUpdate = true;
      geometry.computeVertexNormals();
      corn.current!.visible = variant === "corn";
      // Move intact surface layers with the level; remove grains only at the floor.
      corn.current!.position.y = Math.max(0, fill * capacity - surfaceHeight);
      let count = 0;
      while (count < samples.length && samples[count].y <= fill * capacity) count++;
      corn.current!.count = count;
      if (windowCorn.current && windowBacking.current) {
         const fillHeight = fill * capacity;
         // Reveal whole visor rows so the surface follows the same short vertical steps.
         let windowCount = 0;
         while (windowCount < WINDOW_KERNELS.length && WINDOW_KERNELS[windowCount + 6].y <= fillHeight) windowCount += 7;
         windowCorn.current.count = windowCount;
         const lastWindowRow = windowCount ? WINDOW_KERNELS[windowCount - 1].y : 0;
         const lastSurfaceLayer = count ? samples[count - 1].y : 0;
         corn.current!.position.y = Math.max(0, lastWindowRow - lastSurfaceLayer);
         corn.current!.visible = windowCorn.current.visible = windowBacking.current.visible = variant === "corn" && windowCount > 0;
         const backingHeight = Math.min(fillHeight, lastWindowRow + 0.055);
         windowBacking.current.position.y = base + backingHeight / 2;
         windowBacking.current.scale.y = Math.max(0.001, backingHeight);
      }
      residue.current!.visible = variant === "corn" && (round || fill < 0.03);
   });
   return <group name={round ? "tank-content" : "container-content"}>
      <mesh ref={water} geometry={geometry} material={round ? TANK_WATER_MATERIAL : WATER_MATERIAL} renderOrder={1} />
      <instancedMesh ref={puddles} name="water-residue" args={[WATER_PUDDLE_GEOMETRY, WATER_MATERIAL, 12]} />
      <instancedMesh ref={corn} name="corn-fill" args={[KERNEL_GEOMETRY, KERNEL_MATERIAL, samples.length]} castShadow receiveShadow />
      {round && <>
         <mesh ref={windowBacking} name="corn-window-backing" position={[0, base, 0.51]} receiveShadow>
            <boxGeometry args={[0.67, 1, 0.012]} />
            <meshStandardMaterial color="#bb8c22" roughness={0.78} />
         </mesh>
         <instancedMesh ref={windowCorn} name="corn-window-skin" args={[KERNEL_GEOMETRY, KERNEL_MATERIAL, WINDOW_KERNELS.length]} castShadow receiveShadow />
      </>}
      <instancedMesh ref={residue} name="corn-residue" args={[KERNEL_GEOMETRY, KERNEL_MATERIAL, 18]} castShadow receiveShadow />
   </group>;
}

const inletPipe = new TubeGeometry(new CubicBezierCurve3(
   new Vector3(WATER_VALVE.x, .02, WATER_VALVE.z),
   new Vector3(WATER_VALVE.x, 1.53, WATER_VALVE.z),
   new Vector3(WATER_VALVE.x, 1.1, WATER_VALVE.z),
   new Vector3(.20, 1.1, .16),
), 32, .027, 10, false);

function WaterInlet({ readValve }: Pick<SupplyContentState, "readValve">) {
   const lever = useRef<Group>(null);
   useFrame(() => { lever.current!.rotation.y = (readValve?.() ?? 0) * Math.PI / 2; });
   return <group name="manual-water-inlet">
      <mesh geometry={inletPipe} castShadow>
         <meshStandardMaterial color="#526265" metalness={.48} roughness={.55} />
      </mesh>
      <mesh position={[WATER_VALVE.x, .025, WATER_VALVE.z]}>
         <cylinderGeometry args={[.065, .074, .05, 12]} />
         <meshStandardMaterial color="#535c5d" metalness={.45} roughness={.67} />
      </mesh>
      <group position={[WATER_VALVE.x, WATER_VALVE.y, WATER_VALVE.z]}>
         <mesh position={[0, -.049, -.012]} castShadow>
            <cylinderGeometry args={[.048, .043, .105, 8]} />
            <meshStandardMaterial color="#aa834a" metalness={.62} roughness={.38} />
         </mesh>
         <group ref={lever}>
            <mesh castShadow>
               <boxGeometry args={[.145, .025, .042]} />
               <meshStandardMaterial color="#b73722" roughness={.55} />
            </mesh>
         </group>
      </group>
   </group>;
}

/** Independent renderer for the reservoir, timber base, visor and outlet. Pivot at ground. */
export function TankAndBase({ variant, level, animation, readLevel, readValve, position, scale = 1, rotationY = 0, id = "tank", onSelect }: SupplyContentState & EnvironmentModelProps) {
   return <group name="tank-and-base" position={position} scale={scale} rotation={[0, rotationY, 0]}
      onClick={(event) => { if (onSelect) { event.stopPropagation(); onSelect(id); } }}>
      <group scale={SUPPLY_TANK_SCALE}>
      <instancedMesh name="tank-timber" args={[TANK_WOOD_GEOMETRY, SUPPLY_WOOD_MATERIAL, 1]} castShadow receiveShadow />
      <instancedMesh name="tank-support-bolts" args={[TANK_SUPPORT_METAL_GEOMETRY, SUPPLY_METAL_MATERIAL, 1]} castShadow receiveShadow />
      {/* Face the fixed isometric view while keeping the support and outlet aligned with the trough. */}
      <group name="reservoir" position={[0, TANK_REST_OFFSET, 0]} rotation={[0, Math.PI / 4, 0]}>
      <SceneAssetBoundary><SiloReservoir /></SceneAssetBoundary>
      <instancedMesh name="silo-visor-frame" args={[TANK_VISOR_FRAME_GEOMETRY, SUPPLY_METAL_MATERIAL, 1]} castShadow receiveShadow />
      <SupplyContent round variant={variant} level={level} animation={animation} readLevel={readLevel} />
      <mesh name="transparent-visor" geometry={VISOR_GEOMETRY} material={VISOR_MATERIAL} position={[0, 2.48, 0]} renderOrder={2} />
      </group>
      </group>
      <instancedMesh name="outlet-collar" args={[SUPPLY_COLLAR_GEOMETRY, SUPPLY_TEXTURED_METAL_MATERIAL, 1]} castShadow receiveShadow />
      <instancedMesh name="elbow-outlet" args={[SUPPLY_PIPE_GEOMETRY, SUPPLY_TEXTURED_METAL_MATERIAL, 1]} castShadow receiveShadow />
      {variant !== "corn" && <WaterInlet readValve={readValve} />}
   </group>;
}

/** Independent renderer for the wooden container and its animated contents. */
export function SupplyContainer({ variant, level, animation, readLevel, position, scale = 1, rotationY = 0, id = "container", onSelect }: SupplyContentState & EnvironmentModelProps) {
   return <group name="supply-container" position={position} scale={scale} rotation={[0, rotationY, 0]}
      onClick={(event) => { if (onSelect) { event.stopPropagation(); onSelect(id); } }}>
      <group scale={SUPPLY_CONTAINER_SCALE}>
      <instancedMesh name="container-timber" args={[CONTAINER_WOOD_GEOMETRY, SUPPLY_WOOD_MATERIAL, 1]} castShadow receiveShadow />
      <instancedMesh name="container-metal" args={[CONTAINER_METAL_GEOMETRY, SUPPLY_METAL_MATERIAL, 1]} castShadow receiveShadow />
      <SupplyContent round={false} variant={variant} level={level} animation={animation} readLevel={readLevel} />
      </group>
   </group>;
}
