import { useMemo, useRef, type MutableRefObject } from "react";
import { SceneAssetBoundary } from "../../../core/loadingContext";
import { useFBX } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Box3, Group, MathUtils, Mesh, MeshStandardMaterial, Vector3, type Object3D } from "three";
import { environmentalModelUrls } from "../../../assets/manifest";
import type { EnvironmentPlacement } from "../../../shared/environmentModel";
import FanAtmosphere, { type FanEffectSettings, type FanMotion } from "../../../environment/effects/FanAtmosphere";

export type FanSpeed = "off" | "low" | "high";
export const FAN_SPEED_OPTIONS: { id: FanSpeed; label: string }[] = [
   { id: "off", label: "off" }, { id: "low", label: "low" }, { id: "high", label: "high" },
];
export const fanSpeed = (value?: string): FanSpeed => value === "low" || value === "high" ? value : "off";
export type FanPlacement = EnvironmentPlacement & FanEffectSettings & { fanSpeed?: string };

const prepared = new WeakMap<Object3D, Mesh[]>();
const SPEED_FACTOR: Record<FanSpeed, number> = { off: 0, low: 1, high: 6 };

/** Bake the authored FBX transform once. Its axle is X; the wall's normal is Z. */
function rotorParts(source: Object3D) {
   const cached = prepared.get(source);
   if (cached) return cached;
   source.updateMatrixWorld(true);
   const center = new Box3().setFromObject(source).getCenter(new Vector3());
   const parts: Mesh[] = [];
   let radius = 0;
   source.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      const geometry = node.geometry.clone().applyMatrix4(node.matrixWorld);
      geometry.translate(-center.x, -center.y, -center.z);
      geometry.rotateY(Math.PI / 2);
      const positions = geometry.getAttribute("position");
      for (let i = 0; i < positions.count; i++) radius = Math.max(radius, Math.hypot(positions.getX(i), positions.getY(i)));
      const original = Array.isArray(node.material) ? node.material[0] : node.material;
      const material = original instanceof MeshStandardMaterial ? original.clone() : new MeshStandardMaterial({
         map: original.map ?? null, color: original.color ?? "#92999a",
      });
      // Keep the painted texture, with a slightly brighter base and tighter metal highlights.
      material.color.multiplyScalar(1.3);
      material.roughness = 0.36;
      material.metalness = 0.12;
      parts.push(new Mesh(geometry, material));
   });
   for (const part of parts) {
      part.geometry.scale(0.5 / radius, 0.5 / radius, 0.5 / radius);
      part.geometry.computeBoundingBox();
      part.geometry.computeBoundingSphere();
   }
   prepared.set(source, parts);
   return parts;
}

function FanRotor({ motion }: { motion: MutableRefObject<FanMotion> }) {
   const source = useFBX(environmentalModelUrls.fan);
   const parts = useMemo(() => rotorParts(source), [source]);
   const pivot = useRef<Group>(null);
   useFrame((state, delta) => {
      if (!pivot.current || motion.current.speed < 0.001) return;
      const radiansPerSecond = Math.PI * motion.current.speed;
      pivot.current.rotation.z = (pivot.current.rotation.z - radiansPerSecond * delta) % (Math.PI * 2);
      state.invalidate();
   });
   return <group ref={pivot} name="fan-blades-pivot" dispose={null}>
      {parts.map((part, index) => <mesh key={index} name="fan-blades" geometry={part.geometry} material={part.material} castShadow receiveShadow />)}
   </group>;
}

/** Airflow coasts down smoothly; daylight remains visible even with the motor off. */
function FanUnit({ placement, mounted }: { placement: FanPlacement; mounted: boolean }) {
   const { id, position, rotationY = 0, scale = 1, onSelect } = placement;
   const speed = fanSpeed(placement.fanSpeed);
   const motion = useRef<FanMotion>({ speed: 0, strength: 0, light: 1, time: 0 });
   const wasOn = useRef(false);
   const startup = useRef(1);
   useFrame((state, delta) => {
      const on = speed !== "off";
      if (on && !wasOn.current) startup.current = 0;
      wasOn.current = on;
      startup.current += delta;
      const m = motion.current;
      m.speed = MathUtils.damp(m.speed, SPEED_FACTOR[speed], on ? 2.2 : 1.7, delta);
      m.strength = MathUtils.damp(m.strength, on ? 1 : 0, on ? 2.8 : 1.6, delta);
      if (!on && m.strength < 0.001) { m.strength = 0; m.speed = 0; }
      // Two small startup dips, then a steady warm beam without continuous flicker.
      const flicker = startup.current < 0.45 ? 0.72 + 0.28 * Math.abs(Math.cos(startup.current * Math.PI * 7)) : 1;
      m.light = on ? flicker : 1;
      m.time += delta;
      if (on || m.strength > 0.001) state.invalidate();
   });
   return <group userData={{ sceneObjectId: id }} position={position} rotation={[0, rotationY, 0]} scale={scale}
      onClick={onSelect ? (event) => { event.stopPropagation(); onSelect(id); } : undefined}>
      <group position={[0, mounted ? 0.9 : 0.5, 0]}>
         <FanRotor motion={motion} />
         <FanAtmosphere motion={motion} fanLightOpacity={placement.fanLightOpacity} fanDustAmount={placement.fanDustAmount} />
      </group>
   </group>;
}

/** Geometry and textures are cached; each placement owns independent motion and effects. */
export function FanInstances({ placements, mounted = false }: { placements: FanPlacement[]; mounted?: boolean }) {
   return <SceneAssetBoundary>
      {placements.map((placement) => <FanUnit key={placement.id} placement={placement} mounted={mounted} />)}
   </SceneAssetBoundary>;
}
