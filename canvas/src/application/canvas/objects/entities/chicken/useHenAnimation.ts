import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { sampleBirdAnimation, type BirdMotion } from "../../../shared/birdAnimation";
import type { ChickenAnimation } from "./Chicken.types";
import { HEN_SPEC, type BirdRigSpec, type HenRig } from "./henRig";

/** Apply the shared bird motion cycles to the hen's +Z-facing skeleton. */
export default function useHenAnimation(rig: HenRig, animation: ChickenAnimation, spec: BirdRigSpec = HEN_SPEC, motion?: BirdMotion) {
   const clock = useRef(0);
   const previous = useRef(animation);
   const sleepBlend = useRef(0);
   useEffect(() => {
      for (const mesh of rig.meshes) {
         const box = mesh.boundingBox!;
         box.copy(mesh.geometry.boundingBox!).expandByScalar(0.04);
         // eslint-disable-next-line react-hooks/immutability -- These are mutable Three.js bounds owned by this rig.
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
      sleepBlend.current = active === "sleep" ? motion ? 1 : Math.min(1, sleepBlend.current + delta * 1.2) : 0;
      const time = motion?.time ?? clock.current;
      applyHenAnimation(rig, active, time, sleepBlend.current, spec);
   });
}

/** Sample the existing motion at an explicit time, including single-shot loading departures. */
export function applyHenAnimation(rig: HenRig, animation: ChickenAnimation, t: number, sleepBlend = 0, spec: BirdRigSpec = HEN_SPEC) {
   const pose = sampleBirdAnimation(animation, t, sleepBlend);
   const motion = spec.motion;
   if (motion && animation === "peck") {
      pose.bodyPitch = 0.15 + (pose.bodyPitch - 0.15) * (motion.peckBody ?? 1);
      pose.headPitch = 0.1 + (pose.headPitch - 0.1) * (motion.peckHead ?? 1);
      pose.bodyY *= motion.peckDrop ?? 1;
   }
   if (motion && animation === "sleep") pose.headPitch *= motion.sleepHead ?? 1;
   const [bx, by, bz] = spec.rest.body;
   const [, fy, fz] = spec.rest.foot;
   // Walking bob peaks when the legs cross (mid-stance), not at full stride.
   const bodyY = animation === "walk" ? Math.abs(Math.cos(pose.stride)) * 0.04 : pose.bodyY;
   rig.body.position.set(bx, by + bodyY * 0.75, bz);
   rig.body.rotation.x = pose.bodyPitch;
   rig.body.scale.y = pose.squash;
   rig.head.rotation.x = pose.headPitch;
   rig.wingLeft.rotation.z = pose.wingFlap * 0.65;
   rig.wingRight.rotation.z = -pose.wingFlap * 0.65;
   for (const [foot, phase] of [[rig.footLeft, pose.stride], [rig.footRight, pose.stride + Math.PI]] as const) {
      foot.position.z = fz + (pose.stride ? Math.sin(phase) * 0.07 : 0);
      foot.position.y = fy + (pose.feetFollowBody ? pose.bodyY * 0.75 : pose.stride ? Math.max(0, Math.cos(phase)) * 0.09 : 0);
      foot.rotation.x = pose.stride ? -Math.max(0, Math.cos(phase)) * 0.25 : -Math.sin(t * 18 + phase) * 0.35 * pose.footKick;
   }
}
