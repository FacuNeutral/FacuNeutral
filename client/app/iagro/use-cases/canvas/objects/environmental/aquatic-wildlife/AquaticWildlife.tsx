import { useCallback, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BufferGeometry, Color, ConeGeometry, CylinderGeometry, Float32BufferAttribute, InstancedMesh, MeshStandardMaterial, Object3D, SphereGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { fishPose, frogPose } from "./aquaticMotion";

export type AquaticPlacement = { x: number; y: number; z: number; phase: number; jumping?: boolean; color?: "green" | "teal" | "amber";
   swimRadius?: { x: number; z: number }; destination?: { x: number; y: number; z: number } };

/** Local-origin low-poly pieces, shared between all instances. */
function model(frog: boolean, clown = false, frogColor: "green" | "teal" | "amber" = "green") {
   const parts: BufferGeometry[] = [];
   function part(g: BufferGeometry, color: string, position: number[], scale: number[], angle = 0) {
      g.scale(scale[0], scale[1], scale[2]); g.rotateZ(angle); g.translate(position[0], position[1], position[2]);
      const flat = g.index ? g.toNonIndexed() : g;
      if (flat !== g) g.dispose();
      const c = new Color(color), colors: number[] = [];
      for (let i = 0; i < flat.getAttribute("position").count; i++) colors.push(c.r, c.g, c.b);
      flat.setAttribute("color", new Float32BufferAttribute(colors, 3)); parts.push(flat);
   }
   const sphere = () => new SphereGeometry(1, 8, 5);
   if (frog) {
      const palette = { green: ["#61873d", "#80a449", "#547736", "#90ad4e"],
         teal: ["#3b8a9b", "#58b4b4", "#326e85", "#74b5b5"], amber: ["#b08345", "#d2a957", "#8a5d36", "#bca35b"] }[frogColor];
      part(sphere(), palette[0], [0, 0.065, 0], [0.105, 0.065, 0.085]);
      part(sphere(), palette[1], [0.075, 0.09, 0], [0.072, 0.045, 0.082]);
      for (const side of [-1, 1]) {
         part(sphere(), palette[2], [-0.07, 0.035, side * 0.09], [0.072, 0.032, 0.042]);
         part(sphere(), palette[3], [0.09, 0.015, side * 0.09], [0.045, 0.014, 0.026]);
         part(sphere(), "#a1b955", [0.08, 0.125, side * 0.048], [0.025, 0.024, 0.024]);
         part(sphere(), "#263c22", [0.098, 0.13, side * 0.05], [0.01, 0.012, 0.012]);
      }
   } else {
      part(sphere(), clown ? "#f68b22" : "#89987c", [0, 0, 0], [0.16, clown ? 0.066 : 0.042, 0.055]);
      if (clown) {
         for (const x of [-0.065, 0.065]) {
            part(new CylinderGeometry(1, 1, 1, 8), "#222a29", [x, 0, 0], [0.063, 0.026, 0.053], -Math.PI / 2);
            part(new CylinderGeometry(1, 1, 1, 8), "#fff0cc", [x, 0, 0], [0.064, 0.012, 0.054], -Math.PI / 2);
         }
      }
      part(new ConeGeometry(1, 1, 3), clown ? "#202b29" : "#6e816c", [-0.19, 0, 0], [0.072, 0.11, 0.035], -Math.PI / 2);
      if (clown) part(new ConeGeometry(1, 1, 3), "#ed7c19", [-0.19, 0, 0], [0.052, 0.08, 0.036], -Math.PI / 2);
      part(new ConeGeometry(1, 1, 3), clown ? "#222a29" : "#72856b", [-0.035, 0.04, 0], [0.035, 0.045, 0.015]);
      for (const side of [-1, 1]) part(sphere(), "#344940", [0.11, 0.01, side * 0.038], [0.009, 0.009, 0.009]);
   }
   const merged = mergeGeometries(parts)!;
   parts.forEach(p => p.dispose());
   return merged;
}
const fishGeometry = model(false), frogGeometry = model(true), clownGeometry = model(false, true);
const frogGeometries = { green: frogGeometry, teal: model(true, false, "teal"), amber: model(true, false, "amber") };
const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });

function WildlifeBatch({ placements, swimming = false, clown = false, frogColor = "green" }: { placements: AquaticPlacement[]; swimming?: boolean; clown?: boolean; frogColor?: "green" | "teal" | "amber" }) {
   const ref = useRef<InstancedMesh>(null), elapsed = useRef(0);
   const dummy = useMemo(() => new Object3D(), []);
   const update = useCallback((time: number) => {
      const mesh = ref.current;
      if (!mesh) return;
      placements.forEach((p, i) => {
         dummy.position.set(p.x, p.y, p.z);
         dummy.rotation.y = p.phase;
         dummy.rotation.z = 0; dummy.scale.setScalar(1);
         if (!swimming && p.destination) {
            const pose = frogPose(p, time);
            dummy.position.set(pose.x, pose.y, pose.z);
            dummy.rotation.y = pose.angle;
            dummy.scale.y = pose.squash;
         } else if (swimming) {
            const pose = fishPose(p, time);
            dummy.position.set(pose.x, pose.y, pose.z);
            dummy.rotation.y = pose.yaw; dummy.rotation.z = pose.angle;
         }
         dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
   }, [placements, swimming, dummy]);
   useLayoutEffect(() => { update(0); ref.current?.computeBoundingSphere(); }, [update]);
   useFrame((_, delta) => { elapsed.current += delta; update(elapsed.current); });
   return <instancedMesh name={clown ? "coastal-jumping-fish" : swimming ? "swimming-fish" : frogColor === "green" ? "hopping-frogs" : `hopping-frogs-${frogColor}`} key={placements.length} ref={ref} args={[clown ? clownGeometry : swimming ? fishGeometry : frogGeometries[frogColor], material, placements.length]}
      dispose={null} frustumCulled={false} castShadow={!swimming} receiveShadow />;
}

export default function AquaticWildlife({ fish, frogs }: { fish: AquaticPlacement[]; frogs: AquaticPlacement[] }) {
   const swimmers = useMemo(() => fish.filter(p => !p.jumping), [fish]);
   const jumpers = useMemo(() => fish.filter(p => p.jumping), [fish]);
   const coloredFrogs = useMemo(() => ({ green: frogs.filter(p => !p.color || p.color === "green"), teal: frogs.filter(p => p.color === "teal"), amber: frogs.filter(p => p.color === "amber") }), [frogs]);
   return <group name="aquatic-wildlife"><WildlifeBatch placements={swimmers} swimming /><WildlifeBatch placements={coloredFrogs.green} /><WildlifeBatch placements={jumpers} swimming clown />
      <WildlifeBatch placements={coloredFrogs.teal} frogColor="teal" /><WildlifeBatch placements={coloredFrogs.amber} frogColor="amber" /></group>;
}

