import type { AquaticPlacement } from "./AquaticWildlife";

/** Alternate between two stationary pads, with a quiet pause and a short parabolic hop. */
export function frogPose(p: AquaticPlacement, seconds: number) {
   const wait = 7 + p.phase * 0.7, duration = 0.8, cycle = wait + duration;
   const lap = Math.floor(seconds / cycle), local = seconds % cycle;
   const from = lap % 2 ? p.destination! : p, to = lap % 2 ? p : p.destination!;
   const t = Math.max(0, Math.min(1, (local - wait) / duration));
   const crouch = local > wait - 0.2 && local < wait ? (local - wait + 0.2) / 0.2 : 0;
   return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t + Math.sin(t * Math.PI) * 0.38,
      z: from.z + (to.z - from.z) * t, angle: Math.atan2(-(to.z - from.z), to.x - from.x), squash: 1 - crouch * 0.28 };
}

/** One continuous swim path; position, velocity and pitch blend smoothly through each breach. */
export function fishPose(p: AquaticPlacement, seconds: number) {
   const radius = p.swimRadius ?? { x: 0.5, z: 0.28 }, speed = 0.25;
   const a = seconds * speed + p.phase;
   const dx = -Math.sin(a) * radius.x * speed, dz = Math.cos(a) * radius.z * speed;
   let lift = 0, dy = 0;
   if (p.jumping) {
      const cycle = 8 + p.phase, duration = 1.8, local = (seconds + p.phase * 1.7) % cycle;
      const t = Math.max(0, Math.min(1, (local - (cycle - duration)) / duration));
      const s = Math.sin(t * Math.PI);
      lift = 0.65 * s ** 4;
      dy = 0.65 * 4 * s ** 3 * Math.cos(t * Math.PI) * Math.PI / duration;
   }
   return { x: p.x + Math.cos(a) * radius.x, y: p.y + lift, z: p.z + Math.sin(a) * radius.z,
      yaw: Math.atan2(-dz, dx), angle: Math.atan2(dy, Math.hypot(dx, dz)) };
}

export const jumpingFishPose = fishPose;
