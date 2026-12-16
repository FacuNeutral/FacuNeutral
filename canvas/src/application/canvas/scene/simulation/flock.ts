import type { EntityProfile } from "../../data/stageSchema";
import type { ChickenAnimation } from "../../objects/entities/chicken/Chicken.types";
import { containsPoint, movePoint, projectPoint, type CollisionWorld, type Point } from "./collisions";
import { BIRD_FLAP_RATE } from "../../shared/birdAnimation";

export interface BirdRoutine { kind: "sleep" | "disperse" | "leave-rest" | "shelter"; route: Point[]; bedId?: string; destination: Point; releaseAt?: number; wakeAt?: number; height?: number; arrived?: boolean; retryAt?: number; hopAt?: number }

export interface BirdState extends Point {
   id: string; radius: number; yaw: number; animation: ChickenAnimation; remaining: number;
   rare: number; social: number; target?: Point; meeting?: number; random: () => number;
   animationTime: number; clickTime?: number; exiting: Set<string>; routine?: BirdRoutine; height: number;
   commandPosition?: string; departure?: { gateId: string; side: number }; departedGates: Set<string>; forwardSeconds: number;
}
export function seededRandom(id: string) {
   let seed = [...id].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
   return () => { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return seed / 4294967296; };
}
export function createBird(id: string, p: Point, radius: number): BirdState {
   const random = seededRandom(id);
   return { ...p, id, radius, yaw: random() * Math.PI * 2, animation: "idle", remaining: 1 + random() * 3,
      rare: 20 + random() * 20, social: 30 + random() * 30, random, animationTime: 0, exiting: new Set(), height: 0, departedGates: new Set(), forwardSeconds: 0 };
}
export function setBirdAnimation(bird: BirdState, animation: ChickenAnimation) {
   if (bird.animation !== animation) { bird.animation = animation; bird.animationTime = 0; }
}
export function startBirdJumps(bird: BirdState) {
   setBirdAnimation(bird, "flap"); bird.animationTime = 0; bird.remaining = 2 / BIRD_FLAP_RATE;
}
const between = (bird: BirdState, range: readonly unknown[]) => Number(range[0]) + bird.random() * (Number(range[1]) - Number(range[0]));
const peck = (bird: BirdState, p: EntityProfile) => {
   setBirdAnimation(bird, "peck"); bird.animationTime = 0;
   bird.remaining = (p.peckCount[0] + Math.floor(bird.random() * (p.peckCount[1] - p.peckCount[0] + 1))) * Math.PI * 2 / 5;
};

/** Pure behavior engine: no React, models or browser dependencies. */
export function stepFlock(birds: BirdState[], profiles: Map<string, EntityProfile>, world: CollisionWorld, delta: number, canRoam?: (bird: BirdState, index: number) => boolean) {
   const dt = Math.min(delta, .05);
   const positions = birds.map(b => ({ id: b.id, x: b.x, z: b.z, radius: b.radius }));
   for (const [index, bird] of birds.entries()) {
      if (canRoam && !canRoam(bird, index)) continue;
      const p = profiles.get(bird.id)!;
      bird.animationTime += dt;
      if (bird.clickTime !== undefined) { bird.clickTime += dt; if (bird.clickTime >= 1 / BIRD_FLAP_RATE) { bird.clickTime = undefined; bird.forwardSeconds = 1; } }
      if (bird.routine) continue;
      if (p.mode === "sleep") { setBirdAnimation(bird, "idle"); continue; }
      if (p.mode !== "bird") { setBirdAnimation(bird, ["idle", "walk", "peck", "flap", "sleep", "crow"].includes(p.animation) ? p.animation as ChickenAnimation : "idle"); continue; }
      const birdWorld = bird.departedGates.size ? { ...world, colliders: [...world.colliders, ...(world.gates ?? []).filter(g => bird.departedGates.has(g.id) && !world.colliders.some(c => c.id === g.id))] } : world;
      const access = { exiting: bird.exiting };
      for (const area of world.restAreas ?? []) if (!containsPoint(area.collider, bird, bird.radius + .02)) bird.exiting.delete(area.collider.id);
      // Each landing advances in the facing direction before another jump or decision.
      if (bird.animation === "flap") {
         if (bird.animationTime + 1e-8 < 2 / BIRD_FLAP_RATE) {
            if ((bird.animationTime * BIRD_FLAP_RATE) % 1 >= .82) {
               const next = movePoint(bird, { x: bird.x + Math.sin(bird.yaw) * p.speed * dt, z: bird.z + Math.cos(bird.yaw) * p.speed * dt }, bird.radius, birdWorld, access);
               bird.x = next.x; bird.z = next.z;
               if (next.blocked) bird.yaw += Math.PI / 2;
            }
            continue;
         }
         bird.forwardSeconds = 1;
      }
      const forward = bird.forwardSeconds > 0;
      if (forward) {
         bird.forwardSeconds = Math.max(0, bird.forwardSeconds - dt);
         bird.target = undefined; bird.meeting = undefined;
         setBirdAnimation(bird, "walk"); bird.remaining = Math.max(bird.remaining, bird.forwardSeconds + dt);
      }
      bird.remaining -= dt; bird.rare -= dt; bird.social -= dt;
      if (bird.meeting !== undefined) {
         bird.meeting -= dt;
         if (bird.meeting <= 0) {
            bird.target = undefined; bird.meeting = undefined; startBirdJumps(bird);
            bird.yaw += Math.PI; bird.social = p.socialInterval; bird.rare = p.rareInterval;
            continue;
         }
      }
      if (!forward && bird.social <= 0 && !bird.target && bird.meeting === undefined) {
         const other = birds.find((b, i) => (!canRoam || canRoam(b, i)) && b.id !== bird.id && !b.routine && b.animation !== "flap" && b.forwardSeconds <= 0 && !b.target && b.meeting === undefined && profiles.get(b.id)?.mode === "bird" && Math.hypot(b.x - bird.x, b.z - bird.z) < 5);
         bird.social = p.socialInterval + bird.random() * 20;
         if (other) {
            const target = projectPoint({ x: (bird.x + other.x) / 2, z: (bird.z + other.z) / 2 }, Math.max(bird.radius, other.radius), birdWorld, access);
            for (const b of [bird, other].filter(b => b.forwardSeconds <= 0)) { b.target = target; b.meeting = 9; setBirdAnimation(b, "walk"); b.remaining = 6; b.social = p.socialInterval; }
         }
      }
      if (bird.remaining <= 0) {
         if (bird.rare <= 0) {
            bird.rare = p.rareInterval;
            if (bird.random() < p.rareChance) { startBirdJumps(bird); continue; }
         }
         if (bird.target) { setBirdAnimation(bird, "walk"); bird.remaining = 1; }
         else {
            const choice = bird.random();
            if (choice < .3) { setBirdAnimation(bird, "idle"); bird.remaining = between(bird, p.idleSeconds); }
            else if (choice < .55) peck(bird, p);
            else { setBirdAnimation(bird, "walk"); bird.remaining = between(bird, p.walkSeconds); bird.yaw += (bird.random() - .5) * Math.PI; }
         }
      }
      let dx = 0, dz = 0;
      if (bird.animation === "walk" || bird.animation === "flap") {
         if (bird.target) {
            const distance = Math.hypot(bird.target.x - bird.x, bird.target.z - bird.z);
            if (distance < bird.radius + .35) { peck(bird, p); bird.target = undefined; if (bird.meeting !== undefined) bird.meeting = Math.min(bird.meeting, bird.remaining); }
            else bird.yaw = Math.atan2(bird.target.x - bird.x, bird.target.z - bird.z);
         }
         if ((bird.animation as ChickenAnimation) !== "peck") { dx = Math.sin(bird.yaw) * p.speed; dz = Math.cos(bird.yaw) * p.speed; }
      }
      for (const other of positions) {
         if (other.id === bird.id) continue;
         const x = bird.x - other.x, z = bird.z - other.z, distance = Math.hypot(x, z);
         const desired = bird.meeting !== undefined ? bird.radius + other.radius + .05 : Math.max(p.separation, bird.radius + other.radius + .15);
         if (distance < desired) {
            const strength = (desired - distance) * 1.4;
            const angle = bird.yaw + Math.PI / 2;
            dx += (distance > .001 ? x / distance : Math.sin(angle)) * strength;
            dz += (distance > .001 ? z / distance : Math.cos(angle)) * strength;
         }
      }
      if (bird.animation === "peck") { dx = 0; dz = 0; }
      const next = movePoint(bird, { x: bird.x + dx * dt, z: bird.z + dz * dt }, bird.radius, birdWorld, access);
      if (!next.blocked && Math.hypot(next.x - bird.x, next.z - bird.z) > .0001) {
         bird.yaw = Math.atan2(next.x - bird.x, next.z - bird.z);
         if (bird.animation === "idle") { setBirdAnimation(bird, "walk"); bird.remaining = 1; }
      }
      bird.x = next.x; bird.z = next.z;
      if (next.blocked) {
         bird.yaw = Math.atan2(-dx, -dz) + (bird.random() - .5) * .5;
         bird.target = undefined; bird.meeting = undefined; setBirdAnimation(bird, "walk"); bird.remaining = between(bird, p.walkSeconds);
      }
   }
}
