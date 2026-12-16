import type { EntityProfile, Stage } from "../../data/stageSchema";
import { containsPoint, isFree, movePoint, projectPoint, type Bed, type CollisionAccess, type CollisionWorld, type Point } from "./collisions";
import { type BirdState, setBirdAnimation, stepFlock } from "./flock";
import { findRoute } from "./navigation";
import type { SceneObject } from "../../data/scenarioSchema";
import { HERDING_WALK_RATE, type FarmerAnimation } from "../../objects/entities/farmer/Farmer.types";
import type { EntityRoutine } from "./entityRoutine";
import type { SupplyRoutine } from "./supplyRoutine";

export interface GateState { progress: number; requested: boolean; manualOpen?: boolean; departureComplete?: boolean; activationStamp?: number }
export interface FarmerRoutineState extends Point {
   id: string; gateId: string; phase: "approach" | "herding" | "exit" | "waiting";
   home: Point; homeYaw: number; yaw: number; route: Point[]; animation: FarmerAnimation;
   remaining: number; speed: number; herdingSeconds: number; departureSpacing: number; radius: number;
   bounds?: CollisionWorld["bounds"];
}
export interface RoutineState { time: number; gates: Map<string, GateState>; reservations: Map<string, string>; modes: Map<string, string>; farmer?: FarmerRoutineState; entities?: EntityRoutine; supplies?: SupplyRoutine; storm?: Stage["stormRoutine"]; gatesLocked?: boolean }
export const createRoutineState = (): RoutineState => ({ time: 0, gates: new Map(), reservations: new Map(), modes: new Map() });
export function farmerInsideCorral(state: RoutineState, world: CollisionWorld) {
   const farmer = state.farmer;
   const gate = world.gates?.find(g => g.id === world.restAreas?.[0]?.gateId);
   if (!farmer || !gate || farmer.gateId !== gate.id) return false;
   const depth = (point: Point) => (point.x - gate.x) * Math.sin(gate.yaw) + (point.z - gate.z) * Math.cos(gate.yaw);
   return depth(farmer) * Math.sign(depth(farmer.home)) >= gate.halfZ + farmer.radius;
}
const yawToward = (from: Point, to: Point) => Math.atan2(from.z - to.z, to.x - from.x);

export function continueStormShelter(state: RoutineState, world: CollisionWorld) {
   state.storm = "shelter";
   const farmer = state.farmer;
   const doorway = world.gates?.find(gate => gate.id === farmer?.gateId);
   if (!farmer || !doorway) return;
   farmer.homeYaw = yawToward(farmer.home, doorway);
   if (farmer.phase === "waiting") farmer.yaw = farmer.homeYaw;
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const accessFor = (bird: BirdState, sleeping = false): CollisionAccess => ({ rest: sleeping, exiting: bird.exiting, gates: true });
export function toggleRoutineGate(state: RoutineState, id: string, activationStamp?: number) {
   const gate = state.gates.get(id);
   if (!gate || state.storm || state.gatesLocked || (activationStamp !== undefined && gate.activationStamp === activationStamp)) return;
   gate.activationStamp = activationStamp;
   gate.manualOpen = !(gate.manualOpen ?? gate.requested);
}

/** Use the saved farmer transform as the exact destination, without changing authored placement. */
export function initializeFarmerRoutine(object: SceneObject | undefined, stage: Stage, world: CollisionWorld, state: RoutineState) {
   state.farmer = undefined;
   const config = stage.farmerRoutine, area = world.restAreas?.[0];
   const gate = world.gates?.find(g => g.id === area?.gateId);
   if (!object || !config || !area || !gate) return;
   const radius = .25 * object.size;
   const side = Math.sign((area.collider.x - gate.x) * Math.sin(gate.yaw) + (area.collider.z - gate.z) * Math.cos(gate.yaw)) || 1;
   const inward = { x: Math.sin(gate.yaw) * side, z: Math.cos(gate.yaw) * side };
   const start = projectPoint({ x: gate.x + inward.x * 3, z: gate.z + inward.z * 3 }, radius, world);
   const approach = projectPoint({ x: gate.x + inward.x * 1.05, z: gate.z + inward.z * 1.05 }, radius, world);
   state.farmer = { ...start, id: object.id, gateId: gate.id, phase: "approach", home: { x: object.position[0], z: object.position[2] },
      homeYaw: object.rotation * Math.PI / 180, yaw: Math.atan2(-inward.z, -inward.x), route: findRoute(start, approach, radius, world),
      animation: "walk", remaining: config.herdingSeconds, speed: config.speed, herdingSeconds: config.herdingSeconds,
      departureSpacing: stage.birdRoutine?.departureSpacing ?? .8, radius };
}

export function initializeStormRoutine(
   mode: NonNullable<Stage["stormRoutine"]>, object: SceneObject | undefined, birds: BirdState[],
   world: CollisionWorld, state: RoutineState, previous?: RoutineState,
) {
   const corral = world.gates?.find(gate => gate.id === world.restAreas?.[0]?.gateId);
   const entrance = world.gates?.find(gate => gate.x === world.bounds.maxX);
   if (!object || !corral || !entrance) return;
   state.storm = mode;
   const corralPose = state.gates.get(corral.id)!;
   corralPose.requested = mode === "herd";
   corralPose.progress = 0;
   const radius = .25 * object.size;
   const garden = { x: entrance.x - 5, z: entrance.z };
   const center = projectPoint({ x: (corral.x + world.bounds.minX) / 2, z: corral.z }, radius, world);
   const side = Math.sign((center.x - corral.x) * Math.sin(corral.yaw) + (center.z - corral.z) * Math.cos(corral.yaw));
   const scout = mode === "scout";
   const sheltered = mode === "shelter";
   const keptGarden = mode === "herd" && previous?.storm === "scout";
   const keptCorral = sheltered && (previous?.storm === "shelter" ||
      (previous?.storm === "herd" && previous.gates.get(corral.id)?.departureComplete));
   const bounds = scout ? { ...world.bounds, maxX: entrance.x + 2 } : world.bounds;
   const doorway = scout ? entrance : corral;
   const pathWorld = { ...world, bounds, colliders: world.colliders.filter(box => box.id !== doorway.id) };
   const start = scout ? { x: entrance.x + .9, z: entrance.z } : sheltered ? center : keptGarden && previous.farmer
      ? projectPoint({ x: Math.min(previous.farmer.x, entrance.x - .8), z: previous.farmer.z }, radius, world) : garden;
   const home = scout ? garden : center;
   const route = sheltered ? [] : findRoute(start, home, radius, pathWorld);
   const first = route[0] ?? home;
   state.farmer = {
      ...start, id: object.id, gateId: doorway.id, phase: sheltered ? "waiting" : scout ? "exit" : "herding",
      home, homeYaw: yawToward(start, home), yaw: yawToward(start, first),
      route, animation: sheltered ? "idle" : scout ? "tablet-walk" : "herding", remaining: 0,
      speed: scout ? 1.35 : 2.3, herdingSeconds: scout || sheltered ? 0 : 18, departureSpacing: 0, radius, bounds,
   };
   if (sheltered) continueStormShelter(state, world);
   if (scout) state.gates.get(entrance.id)!.requested = true;

   const sorted = [...birds].sort((a, b) => a.id.localeCompare(b.id));
   for (const [index, bird] of sorted.entries()) {
      const destination = projectPoint({
         x: center.x + (index % 2 ? .65 : -.45),
         z: center.z + (index - (sorted.length - 1) / 2) * 1.35,
      }, bird.radius + .12, world);
      if (sheltered ? !keptCorral : !keptGarden) {
         const spawn = sheltered ? destination : projectPoint({
            x: corral.x + 3 + (index % 3) * 4.5,
            z: corral.z + (Math.floor(index / 3) - 1) * 3.6,
         }, bird.radius + .12, world);
         Object.assign(bird, spawn);
         bird.routine = undefined;
         bird.height = 0;
         setBirdAnimation(bird, "idle");
      }
      if (mode === "herd") {
         const depth = (bird.x - corral.x) * Math.sin(corral.yaw) + (bird.z - corral.z) * Math.cos(corral.yaw);
         bird.departure = { gateId: corral.id, side: -side };
         if (depth * side > corral.halfZ + bird.radius + .75) bird.departedGates.add(corral.id);
         bird.routine = { kind: "shelter", destination, route: [], releaseAt: .35 + distance(bird, corral) * .12,
            hopAt: bird.random() < .5 ? 1 + bird.random() * 2 : undefined };
      }
   }
}

function stepFarmerRoutine(birds: BirdState[], world: CollisionWorld, state: RoutineState, dt: number) {
   const farmer = state.farmer;
   if (!farmer || farmer.phase === "waiting") return;
   const gate = state.gates.get(farmer.gateId);
   if (farmer.phase === "herding" && !state.storm) {
      farmer.remaining = Math.max(0, farmer.remaining - dt);
      if (farmer.remaining <= 1e-8) {
         farmer.phase = "exit"; farmer.animation = "walk";
         const departures = birds.filter(b => b.routine?.kind === "disperse").sort((a, b) => (a.routine.releaseAt ?? 0) - (b.routine.releaseAt ?? 0));
         departures.forEach((bird, index) => { bird.routine.releaseAt = state.time + index * farmer.departureSpacing; bird.routine.wakeAt = state.time; });
      }
   }
   const next = farmer.route[0];
   if (next) {
      const speed = farmer.speed * (farmer.phase === "herding" ? HERDING_WALK_RATE : 1);
      const length = distance(farmer, next), travel = Math.min(length, speed * dt);
      const movementWorld = { ...world, bounds: farmer.bounds ?? world.bounds, colliders: [...world.colliders.filter(c => c.kind !== "gate"), ...(world.gates ?? []).filter(g => (state.gates.get(g.id)?.progress ?? 0) < .999)] };
      const moved = movePoint(farmer, { x: farmer.x + (next.x - farmer.x) / Math.max(length, .001) * travel, z: farmer.z + (next.z - farmer.z) / Math.max(length, .001) * travel }, farmer.radius, movementWorld);
      if (distance(farmer, moved) > .0001) farmer.yaw = Math.atan2(-(moved.z - farmer.z), moved.x - farmer.x);
      farmer.x = moved.x; farmer.z = moved.z;
      if (distance(farmer, next) < .03) farmer.route.shift();
   }
   if (farmer.route.length || (farmer.phase === "herding" && !state.storm)) return;
   if (farmer.phase === "approach") {
      const doorway = world.gates?.find(g => g.id === farmer.gateId);
      if (!doorway || distance(farmer, doorway) > 1.35) return;
      farmer.yaw = Math.atan2(-(doorway.z - farmer.z), doorway.x - farmer.x);
      farmer.phase = "herding"; farmer.animation = "herding";
      if (gate) { gate.manualOpen = undefined; gate.requested = true; }
      farmer.route = findRoute(farmer, farmer.home, farmer.radius, world, { gates: true });
   } else {
      if (distance(farmer, farmer.home) > .04) return;
      farmer.x = farmer.home.x; farmer.z = farmer.home.z; farmer.yaw = farmer.homeYaw;
      farmer.phase = "waiting"; farmer.animation = state.storm === "scout" ? "tablet-standing" : "idle";
      if (state.storm === "scout" && gate) gate.requested = false;
   }
}

function reserveBed(bird: BirdState, world: CollisionWorld, state: RoutineState): { bed: Bed; route: Point[] } | undefined {
   const beds = (world.restAreas ?? []).flatMap(area => area.beds).filter(bed => !state.reservations.has(bed.id)).sort((a, b) => distance(a, bird) - distance(b, bird) || a.id.localeCompare(b.id));
   for (const bed of beds) {
      const route = findRoute(bird, bed, bird.radius, world, accessFor(bird, true));
      if (route.length) { state.reservations.set(bed.id, bird.id); return { bed, route }; }
   }
}

function leaveRest(bird: BirdState, world: CollisionWorld) {
   const area = world.restAreas?.find(area => containsPoint(area.collider, bird, bird.radius));
   if (!area) return;
   bird.exiting.add(area.collider.id);
   const box = area.collider;
   const destinations = [
      { x: box.x + box.halfX + bird.radius + .2, z: bird.z }, { x: box.x - box.halfX - bird.radius - .2, z: bird.z },
      { x: bird.x, z: box.z + box.halfZ + bird.radius + .2 }, { x: bird.x, z: box.z - box.halfZ - bird.radius - .2 },
   ].sort((a, b) => distance(a, bird) - distance(b, bird));
   for (const target of destinations) {
      if (!isFree(target, bird.radius, world, { gates: true })) continue;
      const route = findRoute(bird, target, bird.radius, world, accessFor(bird));
      if (route.length) { bird.routine = { kind: "leave-rest", destination: target, route }; return; }
   }
}

/** Morning starts on reserved beds; destinations are authored per bird in the stage database. */
export function initializeRoutines(birds: BirdState[], profiles: Map<string, EntityProfile>, world: CollisionWorld, state: RoutineState, routine?: Stage["birdRoutine"]) {
   state.time = 0; state.reservations.clear(); state.modes.clear(); state.gates.clear();
   for (const gate of world.gates ?? []) {
      const open = !world.colliders.some(c => c.id === gate.id);
      state.gates.set(gate.id, { progress: open ? 1 : 0, requested: open });
   }
   if (routine) for (const area of world.restAreas ?? []) if (area.gateId) state.gates.set(area.gateId, { progress: 0, requested: false });
   for (const bird of birds) {
      bird.routine = undefined; bird.target = undefined; bird.meeting = undefined; bird.clickTime = undefined;
      bird.exiting.clear(); bird.departedGates.clear(); bird.departure = undefined; bird.forwardSeconds = 0;
      if (routine) {
         const assigned = reserveBed(bird, world, state);
         const area = assigned ? world.restAreas?.find(a => a.beds.some(b => b.id === assigned.bed.id)) : world.restAreas?.[0];
         if (area) {
            // Extra birds rest on free floor beside the beds, without sharing a bed.
            const start = assigned?.bed ?? projectPoint({ x: area.collider.x + area.collider.halfX + bird.radius + .2, z: area.collider.z }, bird.radius, world, { gates: true });
            const p = projectPoint(start, bird.radius, world, { rest: true, gates: true });
            bird.x = p.x; bird.z = p.z; bird.height = assigned?.bed.y ?? 0;
            if (area) bird.exiting.add(area.collider.id);
            const gate = world.gates?.find(g => g.id === area.gateId);
            if (gate) bird.departure = { gateId: gate.id, side: Math.sign((area.collider.x - gate.x) * Math.sin(gate.yaw) + (area.collider.z - gate.z) * Math.cos(gate.yaw)) || 1 };
            const authored = routine.gardenPoints[bird.id];
            const fallback = { x: world.bounds.minX + (world.bounds.maxX - world.bounds.minX) * .65, z: world.bounds.minZ + 2 + birds.indexOf(bird) * 1.8 };
            const destination = projectPoint(authored ? { x: authored[0], z: authored[1] } : fallback, bird.radius + .35, world, { gates: true });
            bird.routine = { kind: "disperse", bedId: assigned?.bed.id, route: [], destination, releaseAt: routine.sleepSeconds, wakeAt: routine.sleepSeconds, height: assigned?.bed.y ?? 0 };
            setBirdAnimation(bird, "sleep");
         }
      } else if (profiles.get(bird.id)?.animation !== "sleep") leaveRest(bird, world);
   }
   if (routine) {
      const departures = birds.filter(b => b.routine?.kind === "disperse").sort((a, b) => {
         const gate = world.gates?.find(g => world.restAreas?.some(area => area.gateId === g.id));
         return gate ? distance(a, gate) - distance(b, gate) || a.id.localeCompare(b.id) : a.id.localeCompare(b.id);
      });
      departures.forEach((bird, index) => { bird.routine.releaseAt = routine.sleepSeconds + index * routine.departureSpacing; });
   }
   for (const bird of birds) { const mode = profiles.get(bird.id)?.mode ?? "bird"; state.modes.set(bird.id, mode === "sleep" ? "" : mode); }
}

/** Profiles can change without resetting positions, reservations or neighboring birds. */
export function updateRoutineProfiles(birds: BirdState[], profiles: Map<string, EntityProfile>, world: CollisionWorld, state: RoutineState) {
   for (const bird of birds) {
      const mode = profiles.get(bird.id)?.mode;
      if (mode === "sleep" && (state.modes.get(bird.id) !== mode || !bird.routine)) {
         for (const [bed, occupant] of state.reservations) if (occupant === bird.id) state.reservations.delete(bed);
         const assigned = reserveBed(bird, world, state);
         bird.target = undefined; bird.meeting = undefined;
         bird.routine = assigned ? { kind: "sleep", destination: assigned.bed, route: assigned.route, bedId: assigned.bed.id, height: assigned.bed.y } : undefined;
         if (!assigned) setBirdAnimation(bird, "idle");
      } else if (state.modes.get(bird.id) === "sleep" && mode !== "sleep") {
         bird.routine = undefined;
         for (const [bed, occupant] of state.reservations) if (occupant === bird.id) state.reservations.delete(bed);
         leaveRest(bird, world);
      }
      state.modes.set(bird.id, mode ?? "bird");
   }
}

export function stepRoutines(birds: BirdState[], profiles: Map<string, EntityProfile>, world: CollisionWorld, state: RoutineState, dt: number) {
   state.time += dt;
   updateRoutineProfiles(birds, profiles, world, state);
   stepFarmerRoutine(birds, world, state, dt);
   for (const gate of world.gates ?? []) {
      const pose = state.gates.get(gate.id);
      if (!pose) continue;
      for (const bird of birds) {
         if (bird.departure?.gateId !== gate.id || bird.departedGates.has(gate.id)) continue;
         const normal = (bird.x - gate.x) * Math.sin(gate.yaw) + (bird.z - gate.z) * Math.cos(gate.yaw);
         const clearance = state.storm ? .75 : .2;
         if (normal * bird.departure.side < -(gate.halfZ + bird.radius + clearance)) bird.departedGates.add(gate.id);
      }
      const departures = birds.filter(b => b.departure?.gateId === gate.id);
      const herdGate = (state.storm === "herd" || state.storm === "shelter") && state.farmer?.gateId === gate.id;
      const finished = herdGate ? state.farmer?.phase === "waiting" && departures.every(b => b.departedGates.has(gate.id))
         : departures.length > 0 && departures.every(b => b.departedGates.has(gate.id));
      if (finished && !pose.departureComplete) { pose.manualOpen = undefined; pose.departureComplete = true; }
      const approaching = birds.some(b => {
         if (b.departedGates.has(gate.id)) return false;
         if (!b.routine?.route.length) return false;
         const dx = b.x - gate.x, dz = b.z - gate.z, c = Math.cos(gate.yaw), s = Math.sin(gate.yaw);
         const departureSpeed = b.routine.kind === "disperse" ? 2 : 1;
         const lead = b.radius + gate.halfZ + Math.max(.35, profiles.get(b.id)?.speed ?? .55) * departureSpeed * .8 + .15;
         return Math.abs(dx * s + dz * c) < lead && Math.abs(dx * c - dz * s) < gate.halfX + b.radius;
      });
      const farmerApproaching = state.farmer?.gateId === gate.id && state.farmer.phase === "approach";
      pose.requested = pose.manualOpen ?? (!farmerApproaching && !finished && (approaching || pose.requested));
      const occupied = birds.some(b => containsPoint(gate, b, b.radius + .1)) || (state.farmer && containsPoint(gate, state.farmer, state.farmer.radius + .1));
      if (pose.requested) pose.progress = Math.min(1, pose.progress + dt / .65);
      else if (!occupied) pose.progress = Math.max(0, pose.progress - dt / .65);
   }
   const managed = new Set(state.gates.keys());
   const movementWorld = { ...world, colliders: [...world.colliders.filter(c => !managed.has(c.id)), ...(world.gates ?? []).filter(g => (state.gates.get(g.id)?.progress ?? 1) < .999)] };
   for (const bird of birds) {
      const program = bird.routine;
      if (!program) continue;
      const profile = profiles.get(bird.id)!;
      if (program.kind === "disperse" && (state.farmer?.phase === "approach" || state.farmer?.phase === "herding")) { setBirdAnimation(bird, state.time < (program.wakeAt ?? 0) ? "sleep" : "idle"); continue; }
      if (program.kind === "disperse" && state.time + 1e-8 < program.releaseAt) { setBirdAnimation(bird, state.time < program.wakeAt ? "sleep" : "idle"); continue; }
      if (program.kind === "shelter" && state.time < (program.releaseAt ?? 0)) { setBirdAnimation(bird, "idle"); continue; }
      if (program.arrived && program.kind === "sleep") { setBirdAnimation(bird, "sleep"); continue; }
      if (!program.route.length && state.time >= (program.retryAt ?? 0)) {
         program.route = findRoute(bird, program.destination, bird.radius, world, accessFor(bird, program.kind === "sleep"));
         program.retryAt = state.time + 1;
         if (program.route.length) program.destination = program.route[program.route.length - 1];
      }
      const next = program.route[0];
      if (!next) { setBirdAnimation(bird, "idle"); continue; }
      const length = distance(bird, next);
      const priority = program.releaseAt ?? birds.indexOf(bird);
      const closeBird = birds.some(other => {
         if (other === bird || other.routine?.arrived || other.animation === "sleep") return false;
         if (program.kind === "shelter" && other.routine?.kind !== "shelter") return false;
         // Earlier departures have right of way: adjacent sleepers cannot deadlock the queue.
         if (other.routine && (other.routine.releaseAt ?? birds.indexOf(other)) > priority) return false;
         return distance(other, bird) < bird.radius + other.radius + .15 && ((other.x - bird.x) * (next.x - bird.x) + (other.z - bird.z) * (next.z - bird.z)) > .05;
      });
      const departureSpeed = program.kind === "shelter" ? 2.6 : program.kind === "disperse" ? 2 : 1;
      const travel = Math.min(length, Math.max(.35, profile.speed) * departureSpeed * dt);
      const moved = closeBird ? { x: bird.x, z: bird.z, blocked: true } : movePoint(bird, { x: bird.x + (next.x - bird.x) / Math.max(length, .001) * travel, z: bird.z + (next.z - bird.z) / Math.max(length, .001) * travel }, bird.radius, movementWorld, accessFor(bird, program.kind === "sleep"));
      // Planned routes retain their destination when waiting for a gate or another departure.
      setBirdAnimation(bird, distance(bird, moved) > .0001 ? "walk" : "idle");
      if (distance(bird, moved) > .0001) bird.yaw = Math.atan2(moved.x - bird.x, moved.z - bird.z);
      bird.x = moved.x; bird.z = moved.z;
      if (program.hopAt !== undefined && state.time >= program.hopAt && bird.clickTime === undefined &&
          bird.departedGates.size === 0 && !moved.blocked) {
         bird.clickTime = 0;
         program.hopAt = state.time + 1.2 + bird.random() * 1.4;
      }
      const bed = (world.restAreas ?? []).flatMap(a => a.beds).find(b => b.id === program.bedId);
      bird.height = bed ? bed.y * Math.max(0, 1 - distance(bird, bed) / .8) : Math.max(0, bird.height - dt);
      if (distance(bird, next) < .06) program.route.shift();
      if (!program.route.length && distance(bird, program.destination) < bird.radius + .12) {
         if (program.kind === "sleep") { program.arrived = true; bird.height = program.height ?? 0; setBirdAnimation(bird, "sleep"); }
         else {
            if (program.bedId) state.reservations.delete(program.bedId);
            bird.routine = undefined; bird.height = 0; bird.remaining = 1 + bird.random() * 2; setBirdAnimation(bird, "idle");
            if (program.kind === "shelter") { bird.forwardSeconds = 0; bird.clickTime = undefined; }
         }
      }
   }
   stepFlock(birds, profiles, movementWorld, dt);
}
