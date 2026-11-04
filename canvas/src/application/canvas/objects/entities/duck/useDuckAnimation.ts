/* eslint-disable react-hooks/immutability -- This hook animates an instance-owned Three.js rig, not React state. */
import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { sampleBirdAnimation, type BirdMotion } from "../../../shared/birdAnimation";
import type { DuckAnimation } from "./Duck.types";
import type { DuckRig } from "./duckRig";

/** Apply the hen's motion cycles to the duck's +Z-facing skeleton and shorter proportions. */
export default function useDuckAnimation(rig: DuckRig, animation: DuckAnimation, motion?: BirdMotion) {
   const clock = useRef(0);
   const previous = useRef<string>(animation);
   const sleepBlend = useRef(0);
   useEffect(() => {
      for (const mesh of rig.meshes) {
         const box = mesh.boundingBox!;
         box.copy(mesh.geometry.boundingBox!).expandByScalar(0.04);
         if (animation === "walk") { box.min.z -= 0.12; box.max.z += 0.12; box.max.y += 0.07; }
         if (animation === "peck") { box.min.y = -0.08; box.max.z += 0.3; }
         if (animation === "flap") { box.min.x -= 0.25; box.max.x += 0.25; box.max.y += 0.6; }
         box.getBoundingSphere(mesh.boundingSphere!);
      }
   }, [rig, animation]);
   useFrame((_, delta) => {
      const active = motion?.animation ?? animation;
      if (previous.current !== active) { clock.current = 0; previous.current = active; }
      else clock.current += delta;
      const time = motion?.time ?? clock.current;
      sleepBlend.current = active === "sleep" ? motion ? 1 : Math.min(1, sleepBlend.current + delta * 1.2) : 0;
      const pose = sampleBirdAnimation(active, time, sleepBlend.current);
      // Walking bob peaks when the legs cross (mid-stance), not at full stride.
      const bodyY = active === "walk" ? Math.abs(Math.cos(pose.stride)) * 0.04 : pose.bodyY;
      rig.body.position.set(0, 0.42 + bodyY * 0.75, -0.07);
      rig.body.rotation.x = pose.bodyPitch;
      rig.body.scale.y = pose.squash;
      rig.head.rotation.x = pose.headPitch;
      rig.wingLeft.rotation.z = pose.wingFlap * 0.65;
      rig.wingRight.rotation.z = -pose.wingFlap * 0.65;
      for (const [foot, phase] of [[rig.footLeft, pose.stride], [rig.footRight, pose.stride + Math.PI]] as const) {
         foot.position.z = -0.13 + (pose.stride ? Math.sin(phase) * 0.07 : 0);
         foot.position.y = 0.12 + (pose.feetFollowBody ? pose.bodyY * 0.75 : pose.stride ? Math.max(0, Math.cos(phase)) * 0.09 : 0);
         // The swinging foot lifts with toes up; the planted foot stays flat so toes never dip under the ground.
         foot.rotation.x = pose.stride ? -Math.max(0, Math.cos(phase)) * 0.25 : -Math.sin(time * 18 + phase) * 0.35 * pose.footKick;
      }
   });
}
