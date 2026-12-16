import { useCallback, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Vector3, type Bone, type Group } from "three";
import { sampleBirdAnimation, type BirdMotion } from "./birdAnimation";

const FLIGHT_SECONDS = 0.72;
const REACTION_SECONDS = 2;
const AIR_TRAVEL = 0.5;

/** Turn toward travel, flap through takeoff, then walk to a gradual stop in two seconds. */
export function useBirdHop({ model, body, head, wingLeft, wingRight, footLeft, footRight }: {
   model: Group; body: Bone; head: Bone; wingLeft: Bone; wingRight: Bone; footLeft: Bone; footRight: Bone;
}, motion?: BirdMotion) {
   const rest = useMemo(() => ({ body: body.position.clone(), feet: [footLeft.position.clone(), footRight.position.clone()] }), [body, footLeft, footRight]);
   const hop = useRef<{ elapsed: number; fromX: number; fromZ: number; toX: number; toZ: number; yaw: number; turn: number } | null>(null);
   const pendingHop = useRef<{ point?: Vector3 } | null>(null);
   const lastInput = useRef<number | undefined>(undefined);
   const requestHop = useCallback((worldPoint?: Vector3, inputStamp?: number) => {
      // The designer picker and R3F can observe the same pointer press.
      if (inputStamp !== undefined && inputStamp === lastInput.current) return;
      lastInput.current = inputStamp;
      if (motion?.requestHop) { motion.requestHop(); return; }
      if (hop.current && hop.current.elapsed < FLIGHT_SECONDS) {
         // Coalesce clicks into one next takeoff, never a long backlog after input stops.
         pendingHop.current = { point: worldPoint?.clone() };
         return;
      }
      pendingHop.current = null;
      // Model translation lives in parent space, including rotated/scaled placements.
      const direction = worldPoint && model.parent
         ? model.position.clone().sub(model.parent.worldToLocal(worldPoint.clone()))
         : new Vector3(0, 0, 1).applyQuaternion(model.quaternion);
      direction.y = 0;
      if (direction.lengthSq() < 0.0001) direction.set(0, 0, 1).applyQuaternion(model.quaternion);
      direction.normalize();
      const landing = model.position.clone().addScaledVector(direction, 0.95);
      landing.y = 0;
      // Keep repeated reactions near the authored placement.
      landing.clampLength(0, 1.5);
      const heading = Math.atan2(landing.x - model.position.x, landing.z - model.position.z);
      // Follow the shortest upright turn, including a click behind the bird.
      const turn = Math.atan2(Math.sin(heading - model.rotation.y), Math.cos(heading - model.rotation.y));
      hop.current = { elapsed: 0, fromX: model.position.x, fromZ: model.position.z,
         toX: landing.x, toZ: landing.z, yaw: model.rotation.y, turn };
   }, [model, motion]);
   useEffect(() => {
      // eslint-disable-next-line react-hooks/immutability -- This instance-owned Three.js group exposes an imperative pointer action.
      model.userData.requestBirdHop = requestHop;
      return () => { delete model.userData.requestBirdHop; hop.current = null; pendingHop.current = null; lastInput.current = undefined; };
   }, [model, requestHop]);
   useFrame((_, delta) => {
      let state = hop.current;
      if (!state) return;
      state.elapsed = Math.min(REACTION_SECONDS, state.elapsed + delta);
      if (state.elapsed >= FLIGHT_SECONDS && pendingHop.current) {
         // Land before the next impulse; repeated presses cannot freeze the bird in midair.
         const overflow = state.elapsed - FLIGHT_SECONDS;
         model.position.set(state.fromX + (state.toX - state.fromX) * AIR_TRAVEL, 0,
            state.fromZ + (state.toZ - state.fromZ) * AIR_TRAVEL);
         const next = pendingHop.current;
         requestHop(next.point);
         state = hop.current!;
         state.elapsed = Math.min(overflow, FLIGHT_SECONDS);
      }
      const air = Math.min(1, state.elapsed / FLIGHT_SECONDS);
      const walk = Math.max(0, (state.elapsed - FLIGHT_SECONDS) / (REACTION_SECONDS - FLIGHT_SECONDS));
      const slowdown = 1 - (1 - walk) ** 2;
      const travel = air * AIR_TRAVEL + slowdown * (1 - AIR_TRAVEL);
      const turn = Math.min(1, state.elapsed / 0.24);
      model.rotation.set(0, state.yaw + state.turn * turn * turn * (3 - 2 * turn), 0);
      model.position.set(state.fromX + (state.toX - state.fromX) * travel,
         4 * air * (1 - air) * 0.62, state.fromZ + (state.toZ - state.fromZ) * travel);
      const airborne = state.elapsed < FLIGHT_SECONDS;
      const blend = Math.min(1, state.elapsed / 0.08, (REACTION_SECONDS - state.elapsed) / 0.18);
      // Distance-driven steps slow with translation instead of sliding at a fixed cadence.
      const walkTime = slowdown * 0.9;
      const pose = sampleBirdAnimation(airborne ? "flap" : "walk", airborne ? state.elapsed : walkTime, 0);
      const wingBlend = airborne ? Math.min(1, (FLIGHT_SECONDS - state.elapsed) / 0.12) : 0;
      wingLeft.rotation.set(wingLeft.rotation.x, wingLeft.rotation.y,
         wingLeft.rotation.z + (pose.wingFlap * 0.65 * wingBlend - wingLeft.rotation.z) * blend);
      wingRight.rotation.set(wingRight.rotation.x, wingRight.rotation.y,
         wingRight.rotation.z + (-pose.wingFlap * 0.65 * wingBlend - wingRight.rotation.z) * blend);
      const strideWeight = Math.min(1, walk / 0.1, (1 - walk) / 0.18);
      const bodyY = rest.body.y + (airborne ? 0 : Math.abs(Math.cos(pose.stride)) * 0.03 * strideWeight);
      body.position.set(rest.body.x, body.position.y + (bodyY - body.position.y) * blend, rest.body.z);
      body.rotation.set(body.rotation.x * (1 - blend), 0, 0);
      body.scale.set(1, body.scale.y + (1 - body.scale.y) * blend, 1);
      head.rotation.set(head.rotation.x + (pose.headPitch - head.rotation.x) * blend, 0, 0);
      for (const [index, foot] of [footLeft, footRight].entries()) {
         const origin = rest.feet[index];
         const phase = pose.stride + index * Math.PI;
         const lift = airborne ? 0 : Math.max(0, Math.cos(phase)) * 0.09 * strideWeight;
         const step = airborne ? 0 : Math.sin(phase) * 0.07 * strideWeight;
         foot.position.set(origin.x, foot.position.y + (origin.y + lift - foot.position.y) * blend,
            foot.position.z + (origin.z + step - foot.position.z) * blend);
         const pitch = airborne ? -Math.sin(state.elapsed * 18 + index * Math.PI) * 0.35
            : -Math.max(0, Math.cos(phase)) * 0.25 * strideWeight;
         foot.rotation.set(foot.rotation.x + (pitch - foot.rotation.x) * blend, 0, 0);
      }
      if (state.elapsed === REACTION_SECONDS) hop.current = null;
   });
   return requestHop;
}
