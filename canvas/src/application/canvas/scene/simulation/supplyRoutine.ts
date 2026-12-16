import type { SceneObject } from "../../data/scenarioSchema";
import type { EntityProfile, Stage } from "../../data/stageSchema";
import { SACK_FADE_SECONDS, PRESS_HOLD_SECONDS, PRESS_TRANSITION_SECONDS, SUPPLY_WALK_RATE, type FarmerAnimation } from "../../objects/entities/farmer/Farmer.types";
import { MathUtils } from "three";
import { SUPPLY_CONTAINER_SCALE, SUPPLY_CONTAINER_EXTENSION, SUPPLY_CONTAINER_X, SUPPLY_TANK_SCALE, SUPPLY_TANK_X, WATER_VALVE, SUPPLY_STEP_HEIGHT, SUPPLY_STEP_Z, SUPPLY_STEP_WIDTH, SUPPLY_STEP_DEPTH } from "../../objects/primary/supply-system/SupplySystem.types";
import { BIRD_FLAP_RATE } from "../../shared/birdAnimation";
import { projectPoint, type CollisionWorld, type Point } from "./collisions";
import { setBirdAnimation, stepFlock, type BirdState } from "./flock";
import { clearSegment, findRoute } from "./navigation";
import { sandboxDimensions } from "../config/sandboxSizing";

type SupplyStage = NonNullable<Stage["supplyRoutine"]>;
const HOME = { x: .4, z: .75 };
const BENCH_SECONDS = 8;
const SCATTER: [number, number][] = [[-4.5, -3], [-1.5, .5], [3, -2], [-5, 2.8], [6, 2.5], [0, -3.5], [-3, 3.5], [2, 3.5], [6, -3.5]];
const yawTo = (a: Point, b: Point) => Math.atan2(a.z - b.z, b.x - a.x);

function atEquipment(o: SceneObject, x: number, z: number): Point {
   const yaw = o.rotation * Math.PI / 180;
   return { x: o.position[0] + (x * Math.cos(yaw) + z * Math.sin(yaw)) * o.size,
      z: o.position[2] + (z * Math.cos(yaw) - x * Math.sin(yaw)) * o.size };
}

export interface SupplyRoutine {
   stage: SupplyStage;
   supply: "corn" | "water";
   gateId?: string;
   opening: number;
   waterRoute: Point[];
   waterContact: Point;
   sackStowed: boolean;
   farmer: Point & { id: string; yaw: number; animation: FarmerAnimation };
   garden: Point;
   cornId: string;
   waterId: string;
   corn: SceneObject;
   water: SceneObject;
   cornLevel: number;
   waterLevel: number;
   phase: "waiting" | "approach" | "refill" | "return" | "done";
   elapsed: number;
   route: Point[];
   returnRoute: Point[];
   contact: Point;
   flock: {
      target: Point; feeder: Point; entry: Point; route: Point[]; halfWidth: number; waiting: number; entering: boolean;
      waterTarget: Point; waterFeeder: Point; waterEntry: Point; mode: "feed" | "water" | "free";
      benchTime: number; height: number; mountTime: number; exitRoute?: Point[];
      exit?: { clearance: Point; landing: Point; height: number };
   }[];
   birdWorld: CollisionWorld;
   roamingWorld: CollisionWorld;
}

function benchExit(bird: BirdState, bench: SceneObject, halfWidth: number, world: CollisionWorld) {
   const yaw = bench.rotation * Math.PI / 180;
   const outward = { x: Math.sin(yaw), z: Math.cos(yaw) };
   const center = atEquipment(bench, SUPPLY_CONTAINER_X, SUPPLY_STEP_Z);
   const radius = Math.max(bird.radius, halfWidth);
   const depth = (bird.x - center.x) * outward.x + (bird.z - center.z) * outward.z;
   const clearDistance = Math.max(0, SUPPLY_STEP_DEPTH / 2 * bench.size + radius + .035 - depth);
   const approachWorld = { ...world, colliders: world.colliders.filter(box => box.id !== `${bench.id}:bench`) };
   for (const side of [0, -.25, .25, -.5, .5, -.85, .85, -1.2, 1.2]) {
      const distance = clearDistance + .32;
      const landing = {
         x: bird.x + outward.x * distance + outward.z * side,
         z: bird.z + outward.z * distance - outward.x * side,
      };
      const clearance = {
         x: MathUtils.lerp(bird.x, landing.x, clearDistance / distance),
         z: MathUtils.lerp(bird.z, landing.z, clearDistance / distance),
      };
      if (clearSegment(bird, clearance, Math.min(radius, .19), approachWorld) &&
         clearSegment(clearance, landing, radius, world)) return { clearance, landing, height: bird.height };
   }
}

function dispersalRoute(landing: Point, bench: SceneObject, radius: number, world: CollisionWorld) {
   const yaw = bench.rotation * Math.PI / 180;
   const dx = landing.x - bench.position[0], dz = landing.z - bench.position[2];
   const lane = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / bench.size - SUPPLY_CONTAINER_X;
   for (const distance of [3, 2, 1.25]) {
      const destination = atEquipment(bench, SUPPLY_CONTAINER_X + lane * 1.6, SUPPLY_STEP_Z + distance / bench.size);
      const route = findRoute(landing, destination, radius, world);
      const end = route.at(-1);
      if (end && Math.hypot(end.x - landing.x, end.z - landing.z) >= distance * .55) return route;
   }
   return [];
}

export function initializeSupplies(stage: SupplyStage, objects: SceneObject[], birds: BirdState[], world: CollisionWorld): SupplyRoutine | undefined {
   const farmer = objects.find(o => o.object === "farmer");
   const corn = objects.find(o => o.object === "supply-system" && o.variant === "corn");
   const water = objects.find(o => o.object === "supply-system" && o.variant !== "corn");
   if (!farmer || !corn || !water) return;
   const radius = .18 * farmer.size;
   const garden = projectPoint(HOME, radius, world);
   const cornStop = projectPoint(atEquipment(corn, SUPPLY_TANK_X + .21, .73), radius, world);
   const waterStop = projectPoint(atEquipment(water, SUPPLY_TANK_X + WATER_VALVE.x - .089, WATER_VALVE.z + .43), radius, world);
   const gate = world.gates?.find(g => g.id === world.restAreas?.[0]?.gateId);
   const area = world.restAreas?.[0]?.collider;
   const inward = gate && area ? Math.sign((area.x - gate.x) * Math.sin(gate.yaw) + (area.z - gate.z) * Math.cos(gate.yaw)) || 1 : 1;
   const tree = objects.find(o => o.object === "tree" && o.variant === "apple" && o.position[0] < 0)
      ?? objects.find(o => o.object === "tree");
   const seat = tree ? atEquipment(tree, 1.45, .2) : garden;
   const gateObject = objects.find(o => o.id === gate?.id);
   const gatePoint = (offset: number) => gateObject ? atEquipment(gateObject, 0, offset) : garden;
   const gateStart = gatePoint(inward * 1.35);
   const gateExit = gatePoint(-inward * 1.9);
   const start = stage === "empty" ? seat : stage === "water" ? cornStop : stage === "refill" ? gateStart : garden;
   const cornContact = atEquipment(corn, SUPPLY_TANK_X + .18, .28);
   const waterContact = atEquipment(water, SUPPLY_TANK_X + WATER_VALVE.x - .089, WATER_VALVE.z);
   const openWorld = { ...world, colliders: world.colliders.filter(box => stage !== "refill" || box.id !== gate?.id) };
   if (stage === "refill" && gate && gateObject) {
      const double = gateObject.variant === "double-gate";
      const length = double ? 1.35 : 2.7;
      for (const hinge of double ? [-1.35, 1.35] : [-1.4]) {
         openWorld.colliders.push({
            ...gate, ...atEquipment(gateObject, hinge, length / 2),
            id: `${gate.id}:open:${hinge}`, kind: "solid",
            halfX: .17 * gateObject.size, halfZ: length / 2 * gateObject.size,
         });
      }
   }
   const birdWorld = { ...openWorld, colliders: openWorld.colliders.flatMap(box => {
      const supply = box.id === corn.id ? corn : box.id === water.id ? water : undefined;
      if (!supply) return [box];
      const tankRadius = .76 * SUPPLY_TANK_SCALE * supply.size;
      return [
         { ...box, ...atEquipment(supply, SUPPLY_TANK_X, 0), halfX: tankRadius, halfZ: tankRadius },
         { ...box, ...atEquipment(supply, SUPPLY_CONTAINER_X, 0),
            halfX: (1.4 + SUPPLY_CONTAINER_EXTENSION / 2) * SUPPLY_CONTAINER_SCALE[0] * supply.size,
            halfZ: .52 * SUPPLY_CONTAINER_SCALE[2] * supply.size },
      ];
   }) };
   const roamingWorld = { ...birdWorld, colliders: [...birdWorld.colliders, ...[corn, water].map(supply => ({
      ...atEquipment(supply, SUPPLY_CONTAINER_X, SUPPLY_STEP_Z), id: `${supply.id}:bench`,
      halfX: SUPPLY_STEP_WIDTH * supply.size / 2, halfZ: SUPPLY_STEP_DEPTH * supply.size / 2,
      yaw: supply.rotation * Math.PI / 180, y: 0, height: SUPPLY_STEP_HEIGHT * supply.size,
   }))] };
   const slots = birds.map((bird, index) => {
      const object = objects.find(o => o.id === bird.id)!;
      const dimensions = sandboxDimensions(object);
      const halfWidth = (object.variant === "rooster" ? dimensions.depth : dimensions.width) * object.size / 2;
      return { index, halfWidth, object };
   }).sort((a, b) => SCATTER[a.index % SCATTER.length][0] - SCATTER[b.index % SCATTER.length][0]);
   const flock: SupplyRoutine["flock"] = [];
   const split = Math.ceil(slots.length / 2);
   const rows = stage === "refill" ? [slots.slice(0, split), slots.slice(split)] : [slots];
   for (const [rowIndex, row] of rows.entries()) {
      let edge = -row.reduce((sum, slot) => sum + slot.halfWidth * 2 + .075, 0) / 2;
      for (const { index, halfWidth, object } of row) {
         const bird = birds[index];
         const [x, z] = SCATTER[index % SCATTER.length];
         const scattered = projectPoint({ x, z }, halfWidth, world);
         const laneOffset = edge + halfWidth + .0375;
         const laneX = SUPPLY_CONTAINER_X + laneOffset / corn.size;
         const waterLaneX = SUPPLY_CONTAINER_X + laneOffset / water.size;
         edge += halfWidth * 2 + .075;
         const feeder = atEquipment(corn, laneX, .14);
         const targetZ = SUPPLY_STEP_Z + (object.variant === "rooster" ? -.085 : 0);
         const target = atEquipment(corn, laneX, targetZ);
         const waterTarget = atEquipment(water, waterLaneX, targetZ);
         const waterFeeder = atEquipment(water, waterLaneX, .14);
         const waterEntry = atEquipment(water, waterLaneX, 1.2);
         const entry = atEquipment(corn, laneX, 1.05);
         const position = stage === "water" ? target : scattered;
         Object.assign(bird, position, { height: 0, yaw: stage === "water" ? yawTo(position, feeder) + Math.PI / 2 : index * 2.4 });
         setBirdAnimation(bird, stage === "water" ? "peck" : "idle");
         bird.animationTime = index * .28;
         const height = SUPPLY_STEP_HEIGHT * corn.size;
         if (stage === "water") bird.height = height;
         const feeds = rowIndex === 0;
         flock[index] = { target, feeder, entry, halfWidth, waiting: 0, entering: false,
            waterTarget, waterFeeder, waterEntry, mode: feeds ? "feed" : "water",
            benchTime: 0, height: feeds ? height : SUPPLY_STEP_HEIGHT * water.size, mountTime: stage === "water" ? 1 : 0,
            route: stage === "corn" || stage === "refill" ? findRoute(scattered, feeds ? entry : waterEntry, halfWidth, birdWorld) : [] };
      }
   }
   // Reserve the entire feeding row while the farmer walks around it.
   const farmerWorld = { ...openWorld, colliders: [...openWorld.colliders, ...flock.filter(slot => slot.mode === "feed").map(({ target, halfWidth }, index) => ({
      ...target, id: `feeding:${index}`, yaw: corn.rotation * Math.PI / 180, halfX: halfWidth + .04, halfZ: halfWidth + .14, y: 0, height: 1,
   }))] };
   const waterRoute = stage === "empty" ? [] : findRoute(cornStop, waterStop, radius, farmerWorld);
   const throughGate = stage === "refill" && gateObject;
   return {
      stage, garden, corn, water, cornId: corn.id, waterId: water.id, cornLevel: stage === "water" ? 1 : 0, waterLevel: 0,
      supply: stage === "water" ? "water" : "corn", gateId: stage === "refill" ? gate?.id : undefined,
      opening: 0, waterRoute, waterContact, sackStowed: stage === "water",
      phase: stage === "empty" ? "waiting" : "approach", elapsed: 0,
      farmer: { ...start, id: farmer.id,
         yaw: stage === "empty" ? -1.16 : gate && stage === "refill" ? yawTo(start, gate) : -.55,
         animation: stage === "empty" ? "tablet" : stage === "water" ? "walk" : gate && stage === "refill" ? "carry" : "carry-walk" },
      contact: stage === "water" ? waterContact : cornContact,
      route: stage === "empty" ? [] : stage === "water" ? waterRoute : throughGate
         ? [gatePoint(0), gateExit, ...findRoute(gateExit, cornStop, radius, openWorld)]
         : findRoute(start, cornStop, radius, openWorld),
      returnRoute: stage === "empty" ? [] : findRoute(waterStop, garden, radius, farmerWorld), flock, birdWorld, roamingWorld,
   };
}

function followRoute(actor: Point, route: Point[], travel: number) {
   const next = route[0];
   if (!next) return undefined;
   const yaw = yawTo(actor, next);
   const distance = Math.hypot(next.x - actor.x, next.z - actor.z);
   if (distance <= travel) {
      Object.assign(actor, next);
      route.shift();
   } else {
      actor.x += Math.cos(yaw) * travel;
      actor.z -= Math.sin(yaw) * travel;
   }
   return yaw;
}

export function stepSupplies(state: SupplyRoutine, birds: BirdState[], profiles: Map<string, EntityProfile>, dt: number) {
   const { farmer, stage } = state;
   if (state.gateId && state.opening < 1) {
      state.opening = Math.min(1, state.opening + dt / .65);
      if (state.opening === 1) farmer.animation = "carry-walk";
      return;
   }
   if (state.phase === "approach" || state.phase === "return") {
      const route = state.phase === "return" ? state.returnRoute : state.route;
      const walkingYaw = followRoute(farmer, route, dt * SUPPLY_WALK_RATE * 1.65);
      if (walkingYaw !== undefined) {
         const angle = walkingYaw - farmer.yaw;
         const shortestTurn = Math.atan2(Math.sin(angle), Math.cos(angle));
         farmer.yaw += shortestTurn * (1 - Math.exp(-dt / .18));
      }
      if (!route.length) {
         if (state.phase === "return") {
            state.phase = "done";
            farmer.animation = "idle";
            farmer.yaw = -.55;
         } else {
            state.phase = "refill";
            farmer.yaw = yawTo(farmer, state.contact);
            farmer.animation = state.supply === "corn" ? "pour-corn" : "press-water";
            state.elapsed = 0;
         }
      }
   } else if (state.phase === "refill") {
      state.elapsed += dt;
      if (state.supply === "corn") {
         state.cornLevel = Math.min(1, state.elapsed / SACK_FADE_SECONDS);
         if (state.elapsed >= SACK_FADE_SECONDS * .68) state.sackStowed = true;
         if (state.elapsed >= SACK_FADE_SECONDS) {
            farmer.animation = stage === "refill" ? "walk" : "idle";
            state.phase = stage === "refill" ? "approach" : "done";
            if (stage === "refill") {
               state.supply = "water";
               state.contact = state.waterContact;
               state.route = state.waterRoute;
            }
         }
      } else {
         state.waterLevel = Math.min(1, Math.max(0, (state.elapsed - PRESS_TRANSITION_SECONDS) / (PRESS_HOLD_SECONDS / 2)));
         if (state.elapsed >= PRESS_HOLD_SECONDS + 2 * PRESS_TRANSITION_SECONDS) {
            state.phase = "return";
            farmer.animation = "walk";
         }
      }
   }
   birds.forEach((bird, index) => {
      const slot = state.flock[index];
      if (slot.exit && slot.exitRoute?.length) {
         const { clearance, landing, height } = slot.exit;
         const next = slot.exitRoute[0];
         if (bird.height === 0) {
            const candidate = { x: bird.x, z: bird.z };
            followRoute(candidate, [next], dt * 1.85);
            if (birds.some(other => other !== bird &&
               Math.hypot(candidate.x - other.x, candidate.z - other.z) <
               Math.min(bird.radius + other.radius + .05, Math.hypot(bird.x - other.x, bird.z - other.z) - 1e-5))) {
               setBirdAnimation(bird, "idle");
               bird.animationTime += dt;
               return;
            }
            setBirdAnimation(bird, "walk");
         }
         const yaw = followRoute(bird, slot.exitRoute, dt * 1.85);
         if (yaw !== undefined) bird.yaw = yaw + Math.PI / 2;
         if (next === landing) {
            const remaining = Math.hypot(landing.x - bird.x, landing.z - bird.z);
            const descent = Math.hypot(landing.x - clearance.x, landing.z - clearance.z);
            bird.height = height * MathUtils.smoothstep(remaining, 0, descent);
         }
         bird.animationTime += dt;
         return;
      }
      if (slot.mode === "free") return;
      bird.animationTime += dt;
      if (bird.clickTime !== undefined) {
         bird.clickTime += dt;
         if (bird.clickTime >= 1 / BIRD_FLAP_RATE) bird.clickTime = undefined;
      }
      if (stage === "water" && slot.mode === "feed") {
         if (state.waterLevel <= 0) return;
         if (!slot.exit) {
            slot.exit = benchExit(bird, state.corn, slot.halfWidth, state.roamingWorld);
            if (slot.exit) slot.exitRoute = [slot.exit.clearance, slot.exit.landing];
            setBirdAnimation(bird, "walk");
            return;
         }
         slot.mode = "water";
         slot.entering = false;
         slot.mountTime = 0;
         slot.route = findRoute(bird, slot.waterEntry, slot.halfWidth, state.roamingWorld);
         slot.exit = undefined;
         setBirdAnimation(bird, "walk");
      }
      if ((slot.mode === "water" ? state.waterLevel : state.cornLevel) <= 0) return;
      const { target, feeder, entry } = slot.mode === "water"
         ? { target: slot.waterTarget, feeder: slot.waterFeeder, entry: slot.waterEntry } : slot;
      const distance = Math.hypot(bird.x - target.x, bird.z - target.z);
      if (bird.animation === "peck") {
         slot.benchTime += dt;
         if (slot.benchTime + 1e-8 >= BENCH_SECONDS) {
            const bench = slot.mode === "water" ? state.water : state.corn;
            slot.exit = benchExit(bird, bench, slot.halfWidth, state.roamingWorld);
            if (!slot.exit) return;
            slot.mode = "free";
            slot.exitRoute = [slot.exit.clearance, slot.exit.landing,
               ...dispersalRoute(slot.exit.landing, bench, Math.max(bird.radius, slot.halfWidth), state.roamingWorld)];
            bird.remaining = 0;
            bird.target = undefined;
            bird.routine = undefined;
            setBirdAnimation(bird, "walk");
         }
         return;
      }
      if (slot.entering && distance < .29) {
         slot.mountTime = Math.min(1, slot.mountTime + dt / .32);
         bird.height = slot.height * slot.mountTime + .14 * Math.sin(Math.PI * slot.mountTime);
      } else {
         bird.height = Math.max(0, bird.height - dt * 1.6);
      }
      if (!slot.route.length && !slot.entering) {
         slot.entering = true;
         slot.route = findRoute(bird, target, Math.min(slot.halfWidth, .19), state.birdWorld);
      }
      const next = { x: bird.x, z: bird.z };
      const travel = dt * (slot.mode === "water" && distance > .7 ? 2.05 : 1.45);
      const yaw = followRoute(next, slot.route.slice(0, 1), travel);
      const others = birds.flatMap((other, j) => other === bird ? [] : [{ other, halfWidth: state.flock[j].halfWidth }]);
      if (yaw !== undefined && others.some(({ other, halfWidth }) =>
         Math.hypot(next.x - other.x, next.z - other.z) <
         Math.min((slot.halfWidth + halfWidth) * (slot.mode === "water" ? .72 : 1) + .025,
            Math.hypot(bird.x - other.x, bird.z - other.z) - 1e-5))) {
         setBirdAnimation(bird, "idle");
         slot.waiting += dt;
         if (slot.waiting >= .35) {
            slot.waiting = 0;
            const colliders = others.map(({ other, halfWidth }) => ({
               x: other.x, z: other.z, id: other.id, halfX: halfWidth * .7, halfZ: halfWidth * .7, yaw: 0, y: 0, height: 1,
            }));
            const goal = slot.entering ? target : entry;
            const detour = findRoute(bird, goal, slot.entering ? Math.min(slot.halfWidth, .19) : slot.halfWidth, { ...state.birdWorld, colliders: [...state.birdWorld.colliders, ...colliders] });
            const end = detour[detour.length - 1];
            if (end && Math.hypot(end.x - goal.x, end.z - goal.z) < .05) slot.route = detour;
         }
         return;
      }
      followRoute(bird, slot.route, travel);
      if (yaw !== undefined) { bird.yaw = yaw + Math.PI / 2; setBirdAnimation(bird, "walk"); }
      if (slot.mountTime >= 1 && Math.hypot(bird.x - target.x, bird.z - target.z) < .07) {
         bird.yaw = yawTo(bird, feeder) + Math.PI / 2;
         setBirdAnimation(bird, "peck");
      }
   });
   stepFlock(birds, profiles, state.roamingWorld, dt, (bird, index) =>
      state.flock[index].mode === "free" && !state.flock[index].exitRoute?.length && bird.height === 0);
}
