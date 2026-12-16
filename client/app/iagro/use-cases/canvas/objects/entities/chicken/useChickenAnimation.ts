//* @type Hook
//* @context Canvas
//* @utility Frame-driven animation of the chicken parts (idle, walk, peck, sleep, flap, crow). Returns refs to attach to the model groups.

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import type { ChickenAnimation, ChickenVec3 } from "./Chicken.types";
import { sampleBirdAnimation } from "../../../shared/birdAnimation";

// Point the body pitches around (center of the torso).
const BODY_PIVOT: [x: number, y: number] = [-0.1, 0.5];
const EYE_OPEN: ChickenVec3 = [1, 1, 1];
const EYE_CLOSED: ChickenVec3 = [1.15, 0.2, 1.4];

export default function useChickenAnimation(animation: ChickenAnimation, lift = 0) {
   const body = useRef<Group>(null);
   const head = useRef<Group>(null);
   const wingLeft = useRef<Group>(null);
   const wingRight = useRef<Group>(null);
   const footLeft = useRef<Group>(null);
   const footRight = useRef<Group>(null);
   const eyeLeft = useRef<Group>(null);
   const eyeRight = useRef<Group>(null);
   const clock = useRef(0);
   const sleepBlend = useRef(0);

   useFrame((_, delta) => {
      clock.current += delta;
      if (animation !== "sleep") sleepBlend.current = 0;
      const t = clock.current;
      if (animation === "sleep") sleepBlend.current = Math.min(1, sleepBlend.current + delta * 1.2);
      const { bodyY, bodyPitch, headPitch, wingFlap, squash, feetFollowBody, stride, eyesClosed, footKick } = sampleBirdAnimation(animation, t, sleepBlend.current);

      if (body.current) {
         // Rotate around the torso center instead of the ground pivot.
         const [px, py] = BODY_PIVOT;
         const cos = Math.cos(bodyPitch);
         const sin = Math.sin(bodyPitch);
         body.current.position.x = px - (px * cos + py * sin);
         body.current.position.y = lift + bodyY + py - (-px * sin + py * cos);
         body.current.rotation.z = -bodyPitch;
         body.current.scale.y = squash;
      }
      if (head.current) head.current.rotation.z = -headPitch;
      if (wingLeft.current) wingLeft.current.rotation.x = wingFlap;
      if (wingRight.current) wingRight.current.rotation.x = -wingFlap;

      const feet = [
         { ref: footLeft, phase: stride },
         { ref: footRight, phase: stride + Math.PI },
      ];
      for (const { ref, phase } of feet) {
         const foot = ref.current;
         if (!foot) continue;
         foot.position.x = 0.02 + (stride ? Math.sin(phase) * 0.12 : 0);
         foot.position.y = feetFollowBody ? bodyY : stride ? Math.max(0, Math.cos(phase)) * 0.07 : 0;
         foot.rotation.z = stride ? -Math.cos(phase) * 0.25 : Math.sin(t * 18 + phase) * 0.35 * footKick;
      }

      for (const eye of [eyeLeft.current, eyeRight.current]) {
         if (eye) eye.scale.set(...(eyesClosed ? EYE_CLOSED : EYE_OPEN));
      }
   });

   return { body, head, wingLeft, wingRight, footLeft, footRight, eyeLeft, eyeRight };
}
