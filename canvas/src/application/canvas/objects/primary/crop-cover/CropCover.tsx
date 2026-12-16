import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { BufferAttribute, BufferGeometry, DoubleSide, Group, InstancedMesh, Mesh, MeshStandardMaterial, MeshPhysicalMaterial, Object3D, PMREMGenerator, type Texture, type WebGLRenderer } from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
   CROP_COVER_LAYOUTS, ROLLER_CORE_RADIUS, coverStart, coverTarget, resolveCoverLifts, sheetProfile, stepCover, type CropCoverProps,
} from "./CropCover.types";

const SAMPLES = 56;
const ROLLER_MATERIAL = new MeshStandardMaterial({ color: "#1f2124", roughness: 0.7, flatShading: true });
const HEM_MATERIAL = new MeshStandardMaterial({ color: "#16181b", roughness: 0.55, metalness: 0.2, flatShading: true });
const FRAME_MATERIAL = new MeshStandardMaterial({ color: "#15171a", roughness: 0.55, metalness: 0.3, flatShading: true });
const METAL_MATERIAL = new MeshStandardMaterial({ color: "#6d7076", roughness: 0.5, metalness: 0.4, flatShading: true });
const WOOD_MATERIAL = new MeshStandardMaterial({ color: "#a8602f", roughness: 0.85, flatShading: true });
WOOD_MATERIAL.userData.woodSurface = "all";
const SOIL_MATERIAL = new MeshStandardMaterial({ color: "#4a2f20", roughness: 1, flatShading: true });
const CROP_MATERIAL = new MeshStandardMaterial({ color: "#b98f3a", roughness: 0.9, flatShading: true });

/** Two-column triangle strip along the sheet; the vertices are rewritten whenever the pose changes. */
function createSheetGeometry() {
   const geometry = new BufferGeometry();
   geometry.setAttribute("position", new BufferAttribute(new Float32Array(SAMPLES * 2 * 3), 3));
   const index: number[] = [];
   for (let i = 0; i < SAMPLES - 1; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      index.push(a, c, b, b, c, d);
   }
   geometry.setIndex(index);
   return geometry;
}

const reflectionCache = new WeakMap<WebGLRenderer, Texture>();
/** The scene has no environment map, so the glossy sheet builds a private studio one to reflect. */
function reflectionEnvironment(gl: WebGLRenderer) {
   let texture = reflectionCache.get(gl);
   if (!texture) {
      const generator = new PMREMGenerator(gl);
      texture = generator.fromScene(new RoomEnvironment(), 0.04).texture;
      generator.dispose();
      reflectionCache.set(gl, texture);
   }
   return texture;
}

function BedFrame({ length, width }: { length: number; width: number }) {
   const h = CROP_COVER_LAYOUTS.bed.railHeight;
   return <group>
      <mesh position={[0, h / 2 - 0.02, 0]} material={SOIL_MATERIAL} receiveShadow>
         <boxGeometry args={[length, h - 0.04, width]} />
      </mesh>
      {[-1, 1].map((side) => <mesh key={`z${side}`} position={[0, h / 2, side * (width / 2 + 0.04)]} material={WOOD_MATERIAL} castShadow receiveShadow>
         <boxGeometry args={[length + 0.16, h, 0.08]} />
      </mesh>)}
      {[-1, 1].map((side) => <mesh key={`x${side}`} position={[side * (length / 2 + 0.04), h / 2, 0]} material={WOOD_MATERIAL} castShadow receiveShadow>
         <boxGeometry args={[0.08, h, width]} />
      </mesh>)}
   </group>;
}

function Crops({ length }: { length: number }) {
   const mesh = useRef<InstancedMesh>(null);
   const { width, railHeight } = CROP_COVER_LAYOUTS.bed;
   const spots = useMemo(() => {
      const list: [number, number][] = [];
      for (let x = -length / 2 + 0.15; x <= length / 2 - 0.1; x += 0.2) {
         for (let z = -width / 2 + 0.15; z <= width / 2 - 0.1; z += 0.2) list.push([x + ((x * 7.3 + z * 3.1) % 0.05), z + ((x * 2.9 + z * 5.7) % 0.05)]);
      }
      return list;
   }, [length, width]);
   useLayoutEffect(() => {
      const dummy = new Object3D();
      spots.forEach(([x, z], i) => {
         dummy.position.set(x, railHeight - 0.02 + 0.13, z);
         dummy.rotation.y = i * 1.7;
         dummy.scale.setScalar(0.85 + ((i * 37) % 10) / 40);
         dummy.updateMatrix();
         mesh.current?.setMatrixAt(i, dummy.matrix);
      });
      if (mesh.current) mesh.current.instanceMatrix.needsUpdate = true;
   }, [spots, railHeight]);
   return <instancedMesh ref={mesh} args={[undefined, undefined, spots.length]} material={CROP_MATERIAL} castShadow>
      <coneGeometry args={[0.05, 0.28, 5]} />
   </instancedMesh>;
}

/**
 * Translucent, glossy black crop awning. A roller on one long edge winds the sheet; the opposite edge ends in a
 * hemmed sleeve. Black rods along both sides and legs at the roller and free edge simulate the supporting structure.
 */
export default function CropCover({ variant = "bed", animation = "covered", rollerLift, edgeLift, position, scale = 1, rotationY = 0, id = "crop-cover", onSelect, sheltering }: CropCoverProps) {
   const { length, width, railHeight, frame } = CROP_COVER_LAYOUTS[variant];
   const { lift, edge } = resolveCoverLifts(variant, rollerLift, edgeLift);
   const gl = useThree((state) => state.gl);
   const progress = useRef(sheltering === undefined ? coverStart(animation) : sheltering ? 1 : 0);
   const core = useRef<Mesh>(null), hem = useRef<Group>(null);
   const capLeft = useRef<Mesh>(null), capRight = useRef<Mesh>(null);
   const frameParts = useRef<Mesh[]>([]);
   const geometry = useMemo(createSheetGeometry, []);
   const material = useMemo(() => new MeshPhysicalMaterial({
      color: "#25282d", transparent: true, opacity: 0.78, roughness: 0.2, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.12,
      envMap: reflectionEnvironment(gl), envMapIntensity: 1.6, flatShading: true, side: DoubleSide,
   }), [gl]);
   useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);

   const sheetHalf = length / 2 - 0.01;
   const apply = (covered: number) => {
      const { points, radius, centerY, end } = sheetProfile(covered, SAMPLES, width, railHeight, lift, edge);
      const position = geometry.getAttribute("position") as BufferAttribute;
      points.forEach(([z, y], i) => {
         position.setXYZ(i * 2, -sheetHalf, y, z);
         position.setXYZ(i * 2 + 1, sheetHalf, y, z);
      });
      position.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
      if (core.current) core.current.position.y = centerY;
      for (const cap of [capLeft.current, capRight.current]) {
         if (!cap) continue;
         cap.scale.set(radius + 0.012, 1, radius + 0.012);
         cap.position.y = centerY;
      }
      if (hem.current) hem.current.position.set(0, end[1], end[0]);

      // Side rods follow the sheet edge from the roller's top to the hem; legs drop from the roller and the free edge to the rails.
      const [sideRod, rollerLeg, edgeLeg] = [0, 1, 2].map((k) => [frameParts.current[k * 2], frameParts.current[k * 2 + 1]]);
      const topY = centerY + radius, centerZ = width / 2, dz = end[0] - centerZ, dy = end[1] - topY, span = Math.max(0.001, Math.hypot(dz, dy));
      for (const rod of sideRod) rod?.position.set(rod.position.x, (topY + end[1]) / 2, (centerZ + end[0]) / 2), rod?.rotation.set(Math.atan2(dz, dy), 0, 0), rod?.scale.set(1, span, 1);
      for (const leg of rollerLeg) leg?.position.set(leg.position.x, (railHeight + centerY) / 2, centerZ), leg?.scale.set(1, centerY - railHeight, 1);
      for (const leg of edgeLeg) leg?.position.set(leg.position.x, (railHeight + end[1]) / 2, end[0]), leg?.scale.set(1, Math.max(0.001, end[1] - railHeight), 1);
   };

   const overridden = sheltering !== undefined;
   useLayoutEffect(() => {
      if (!overridden) progress.current = coverStart(animation);
      apply(progress.current);
   // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [animation, geometry, variant, lift, edge, overridden]);

   useFrame((_, delta) => {
      const target = sheltering === undefined ? coverTarget(animation) : sheltering ? 1 : 0;
      if (progress.current === target) return;
      progress.current = stepCover(progress.current, target, Math.min(delta, 0.1));
      apply(progress.current);
   });

   const centerZ = width / 2;
   return <group name="crop-cover" position={position} scale={scale} rotation={[0, rotationY, 0]}
      onClick={(event) => { if (onSelect) { event.stopPropagation(); onSelect(id); } }}>
      {frame && <><BedFrame length={length} width={width} /><Crops length={length} /></>}
      <mesh geometry={geometry} material={material} castShadow receiveShadow renderOrder={2} />
      <mesh ref={core} position={[0, railHeight + lift + ROLLER_CORE_RADIUS, centerZ]} rotation={[0, 0, Math.PI / 2]} material={ROLLER_MATERIAL}>
         <cylinderGeometry args={[ROLLER_CORE_RADIUS, ROLLER_CORE_RADIUS, length + 0.5, 8]} />
      </mesh>
      <mesh ref={capLeft} position={[-length / 2 - 0.24, 0, centerZ]} rotation={[0, 0, Math.PI / 2]} material={ROLLER_MATERIAL}>
         <cylinderGeometry args={[1, 1, 0.025, 10]} />
      </mesh>
      <mesh ref={capRight} position={[length / 2 + 0.24, 0, centerZ]} rotation={[0, 0, Math.PI / 2]} material={ROLLER_MATERIAL}>
         <cylinderGeometry args={[1, 1, 0.025, 10]} />
      </mesh>
      <mesh position={[length / 2 + 0.34, railHeight + lift + 0.13, centerZ]} rotation={[0, 0, Math.PI / 2]} material={METAL_MATERIAL} castShadow>
         <cylinderGeometry args={[0.09, 0.09, 0.14, 8]} />
      </mesh>
      <mesh position={[-length / 2 - 0.29, railHeight + lift + 0.13, centerZ]} rotation={[0, 0, Math.PI / 2]} material={METAL_MATERIAL}>
         <cylinderGeometry args={[0.025, 0.025, 0.08, 6]} />
      </mesh>
      {[0, 1, 2].flatMap((k) => [-1, 1].map((side) => <mesh key={`frame-${k}-${side}`} ref={(mesh) => { if (mesh) frameParts.current[k * 2 + (side > 0 ? 1 : 0)] = mesh; }}
         position={[side * sheetHalf, 0, 0]} material={FRAME_MATERIAL} castShadow>
         <cylinderGeometry args={[0.018, 0.018, 1, 6]} />
      </mesh>))}
      <group ref={hem} name="crop-cover-sleeve">
         <mesh rotation={[0, 0, Math.PI / 2]} material={HEM_MATERIAL} castShadow>
            <cylinderGeometry args={[0.032, 0.032, 2 * sheetHalf, 8]} />
         </mesh>
      </group>
   </group>;
}
