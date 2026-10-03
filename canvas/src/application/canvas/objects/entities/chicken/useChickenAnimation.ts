//* @type Hook
//* @context Canvas
//* @utility Frame-driven animation of the chicken parts (idle, walk, peck, sleep, flap, crow). Returns refs to attach to the model groups.

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import type { ChickenAnimation, ChickenVec3 } from "./Chicken.types";
import { FLAP_RATE } from "./ChickenDust";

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
      let bodyY = 0;
      let bodyPitch = 0;
      let headPitch = 0;
      let wingFlap = 0;
      let squash = 1;
      let feetFollowBody = false;
      let stride = 0;
      let eyesClosed = false;
      let footKick = 0;

      switch (animation) {
         case "idle":
            bodyY = Math.sin(t * 2) * 0.01;
            headPitch = Math.sin(t * 1.3) * 0.08;
            break;
         case "walk":
            bodyY = Math.abs(Math.sin(t * 8)) * 0.04;
            bodyPitch = Math.sin(t * 8) * 0.03;
            headPitch = Math.sin(t * 16) * 0.1;
            stride = t * 8;
            break;
         case "peck": {
            // Smooth down-and-up cycle; at the bottom the beak touches the ground.
            const p = Math.pow(Math.max(0, Math.sin(t * 5)), 0.7);
            bodyPitch = 0.15 + 0.7 * p;
            headPitch = 0.1 + 0.75 * p;
            bodyY = -0.1 * p;
            break;
         }
         case "sleep": {
            // Ease the body down slowly after entering the state.
            sleepBlend.current = Math.min(1, sleepBlend.current + delta * 1.2);
            const s = sleepBlend.current * sleepBlend.current * (3 - 2 * sleepBlend.current);
            headPitch = 1.0 * s;
            bodyY = -0.1 * s;
            squash = 1 - 0.05 * s + Math.sin(t * 1.5) * 0.012;
            eyesClosed = true;
            break;
         }
         case "crow": {
            // Head and chest thrown back while the wings flutter slightly, in a slow cycle.
            const raw = Math.max(0, Math.sin(t * 1.6));
            const p = raw * raw * (3 - 2 * raw);
            bodyPitch = -0.22 * p;
            headPitch = -0.75 * p;
            wingFlap = p * (0.25 + Math.sin(t * 24) * 0.12);
            break;
         }
         case "flap": {
            // Repeated jumps: parabolic arc with a brief landing between them.
            const phase = (t * FLAP_RATE) % 1;
            const air = 4 * phase * (1 - phase);
            bodyY = air * 0.75;
            bodyPitch = -0.1;
            headPitch = Math.sin(t * 14) * 0.18 - 0.1 * air;
            wingFlap = 0.7 + Math.sin(t * 30) * 0.8;
            feetFollowBody = true;
            footKick = air;
            break;
         }
      }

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
