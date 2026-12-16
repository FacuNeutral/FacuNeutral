import type { ChickenAnimation } from "../objects/entities/chicken/Chicken.types";

export interface BirdMotion { animation: ChickenAnimation; time: number; requestHop?: () => void }
/** Mutable frame clock, like an instance-owned Three.js transform; not React render state. */
export class BirdMotionClock implements BirdMotion {
   animation: ChickenAnimation = "idle";
   time = 0;
   requestHop?: () => void;
   setPose(animation: ChickenAnimation, time: number) { this.animation = animation; this.time = time; }
   setHop(handler?: () => void) { this.requestHop = handler; }
}
export const BIRD_FLAP_RATE = 1.6;
const FLAP_RATE = BIRD_FLAP_RATE;

/** Shared hen motion cycles; each bird applies the pose to its own anatomical pivots. */
export function sampleBirdAnimation(animation: ChickenAnimation, t: number, sleepBlend: number) {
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
         const s = sleepBlend * sleepBlend * (3 - 2 * sleepBlend);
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
         // Each jump lands completely and rests briefly before the next takeoff.
         const flight = Math.min(1, phase / .82);
         const air = 4 * flight * (1 - flight);
         bodyY = air * 0.75;
         bodyPitch = -0.1;
         headPitch = Math.sin(t * 14) * 0.18 - 0.1 * air;
         wingFlap = (0.7 + Math.sin(t * 30) * 0.8) * Math.sin(flight * Math.PI);
         feetFollowBody = true;
         footKick = air;
         break;
      }
   }


   return { bodyY, bodyPitch, headPitch, wingFlap, squash, feetFollowBody, stride, eyesClosed, footKick };
}
