import type { SceneObject } from "../../data/scenarioSchema";
import type { Stage } from "../../data/stageSchema";
import { projectPoint, type CollisionWorld, type Point } from "./collisions";
import { setBirdAnimation, type BirdState } from "./flock";
import { findRoute } from "./navigation";
import type { RoutineState } from "./routines";

export interface EntityRoutine {
   stage: NonNullable<Stage["entityRoutine"]>;
   hiddenId: string; outsideIds: string[]; carried: boolean; ready: boolean;
   phase: "explore" | "approach" | "pickup" | "return" | "release" | "done";
   elapsed: number; pause: number; patrol: number;
   hiding: Point; doorway: Point; inside: Point;
   beds: Map<string, Point & { y: number }>;
   routes: Map<string, Point[]>;
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
/** Use the same front-fence vegetation pocket in every saved farm layout. */
export function entityHidingPoint(world: CollisionWorld): Point {
   return { x: world.bounds.maxX - (world.bounds.maxX - world.bounds.minX) * .46, z: world.bounds.maxZ - 1.65 };
}

export function initializeEntities(stage: NonNullable<Stage["entityRoutine"]>, objects: SceneObject[], birds: BirdState[], world: CollisionWorld, state: RoutineState, previous?: RoutineState) {
   const area = world.restAreas?.[0], object = objects.find(o => o.object === "farmer");
   const gate = world.gates?.find(g => g.id === area?.gateId);
   const hidden = birds.find(b => objects.find(o => o.id === b.id)?.variant === "white");
   if (!area || !object || !gate || !hidden) return;
   const keep = previous?.entities && ((previous.entities.stage === "search" && stage === "scan") ||
      (previous.entities.stage === "scan" && stage === "rescue") || (previous.entities.stage === "rescue" && stage === "sleep") ||
      (previous.entities.stage === "sleep" && stage === "sleep"));
   if (keep) {
      state.entities = previous.entities;
      state.entities.stage = stage;
      state.farmer = previous.farmer;
      state.gates = previous.gates;
      if (stage === "rescue") {
         state.entities.phase = state.entities.ready ? "pickup" : "approach";
         state.entities.elapsed = 0;
         if (!state.entities.ready && state.farmer) state.farmer.route = [];
      }
      return;
   }
   const direction = Math.sign(area.collider.x - gate.x) || -1;
   const inside = projectPoint({ x: gate.x + direction * 3.4, z: gate.z }, .4, world, { gates: true, rest: true });
   const outside = birds.filter(b => b !== hidden && objects.some(o => o.id === b.id && o.object === "chicken" && o.variant !== "rooster")).slice(0, 3);
   const beds = new Map<string, Point & { y: number }>();
   birds.forEach((bird, index) => {
      const bed = area.beds[index];
      const fallback = projectPoint({ x: inside.x + direction * (1 + Math.floor(index / 4)), z: inside.z + (index % 4 - 1.5) * 1.1 }, bird.radius, world, { rest: true, gates: true });
      beds.set(bird.id, bed ?? { ...fallback, y: 0 });
      bird.routine = undefined; bird.target = undefined; bird.meeting = undefined; bird.clickTime = undefined;
      bird.exiting.clear(); bird.departure = undefined;
      const destination = beds.get(bird.id)!;
      Object.assign(bird, { x: destination.x, z: destination.z, height: destination.y });
      setBirdAnimation(bird, "sleep");
   });
   const hiding = projectPoint(entityHidingPoint(world), hidden.radius, world, { gates: true });
   const complete = stage === "sleep";
   if (!complete) {
      Object.assign(hidden, hiding, { height: 0 }); setBirdAnimation(hidden, "idle");
      outside.forEach((bird, index) => {
         Object.assign(bird, projectPoint({ x: gate.x - direction * (1.6 + index * .65), z: gate.z + (index - 1) * 1.5 }, bird.radius, world), { height: 0 });
         setBirdAnimation(bird, "idle");
      });
   }
   const start = projectPoint({ x: gate.x - direction * 3.5, z: gate.z + 3 }, .25 * object.size, world);
   state.farmer = { ...start, id: object.id, gateId: gate.id, phase: "waiting", home: inside, homeYaw: 0, yaw: 0,
      route: [], animation: "idle", remaining: 0, speed: 1.35, herdingSeconds: 0, departureSpacing: 0, radius: .25 * object.size };
   state.entities = { stage, hiddenId: hidden.id, outsideIds: outside.map(b => b.id), carried: false, ready: false,
      phase: complete ? "done" : stage === "rescue" ? "approach" : "explore", elapsed: 0, pause: 2.2, patrol: 0,
      hiding, doorway: { x: gate.x, z: gate.z }, inside, beds, routes: new Map() };
   if (complete) Object.assign(state.farmer, inside);
}

/** A path follower retains collision-planned waypoints; gates open before actors cross them. */
function travel(actor: Point & { yaw: number }, route: Point[], speed: number, dt: number, farmer = false) {
   const next = route[0];
   if (!next) return false;
   const length = distance(actor, next), step = Math.min(length, speed * dt);
   if (length > .001) {
      actor.yaw = farmer ? Math.atan2(actor.z - next.z, next.x - actor.x) : Math.atan2(next.x - actor.x, next.z - actor.z);
      actor.x += (next.x - actor.x) / length * step; actor.z += (next.z - actor.z) / length * step;
   }
   if (distance(actor, next) < .02) route.shift();
   return step > .00001;
}

export function stepEntities(birds: BirdState[], world: CollisionWorld, state: RoutineState, dt: number) {
   const e = state.entities, farmer = state.farmer;
   if (!e || !farmer) return;
   state.time += dt; e.elapsed += dt;
   const hidden = birds.find(b => b.id === e.hiddenId)!;
   const path = (from: Point, to: Point, radius: number) => findRoute(from, to, radius, world, { gates: true, rest: true });
   const gate = state.gates.get(farmer.gateId);
   if (gate) {
      gate.requested = e.phase === "return" || e.phase === "release";
      gate.progress = Math.max(0, Math.min(1, gate.progress + (gate.requested ? dt : -dt) / .65));
   }
   for (const bird of birds) bird.animationTime += dt;
   if (e.phase === "explore") {
      if (e.stage === "scan" && state.time >= 8) {
         e.phase = "approach";
         farmer.route = path(farmer, { x: hidden.x - .65, z: hidden.z - .45 }, farmer.radius);
      } else if (!farmer.route.length) {
         farmer.animation = "idle"; e.pause -= dt;
         if (e.pause <= 0) {
            e.patrol++;
            const target = projectPoint({ x: e.doorway.x + 3 + e.patrol % 2 * 2, z: e.doorway.z + (e.patrol % 3 - 1) * 2 }, farmer.radius, world);
            farmer.route = path(farmer, target, farmer.radius); e.pause = 2.4;
         }
      }
      if (farmer.route.length) farmer.animation = travel(farmer, farmer.route, 1.15, dt, true) ? "walk" : "idle";
      // The three hens roam within small, separate pockets beside the entrance.
      e.outsideIds.forEach((id, index) => {
         const bird = birds.find(b => b.id === id)!;
         let route = e.routes.get(id) ?? [];
         if (!route.length && Math.sin(state.time * .45 + index * 2) > .85) {
            const center = { x: e.doorway.x + 1.6 + index * .65, z: e.doorway.z + (index - 1) * 1.5 };
            route = path(bird, projectPoint({ x: center.x + Math.sin(state.time + index) * .45, z: center.z + Math.cos(state.time + index) * .5 }, bird.radius, world), bird.radius);
            e.routes.set(id, route);
         }
         setBirdAnimation(bird, travel(bird, route, .4, dt) ? "walk" : "idle");
      });
   } else if (e.phase === "approach") {
      if (!farmer.route.length && distance(farmer, hidden) > 1.1) farmer.route = path(farmer, { x: hidden.x - .65, z: hidden.z - .45 }, farmer.radius);
      farmer.animation = travel(farmer, farmer.route, 1.35, dt, true) ? "walk" : "idle";
      if (distance(farmer, hidden) < 1.1) {
         e.ready = true; farmer.animation = "idle";
         if (e.stage === "rescue") { e.phase = "pickup"; e.elapsed = 0; }
      }
   } else if (e.phase === "pickup") {
      farmer.animation = "hold-chicken";
      // Fade the grounded bird into the supported pose, without bending the body.
      e.carried = true;
      if (e.elapsed >= .4) {
         e.phase = "return"; e.elapsed = 0;
         farmer.route = path(farmer, e.inside, farmer.radius);
         for (const id of e.outsideIds) {
            const bird = birds.find(b => b.id === id)!;
            e.routes.set(id, path(bird, e.beds.get(id)!, bird.radius));
         }
      }
   } else if (e.phase === "return") {
      if (gate && gate.progress < 1) { farmer.animation = "hold-chicken"; return; }
      farmer.animation = travel(farmer, farmer.route, 1.15, dt, true) ? "hold-chicken-walk" : "hold-chicken";
      for (const id of e.outsideIds) {
         const bird = birds.find(b => b.id === id)!, route = e.routes.get(id)!;
         const moving = travel(bird, route, .85, dt);
         setBirdAnimation(bird, moving ? "walk" : "idle");
         if (!route.length) bird.height = e.beds.get(id)!.y;
      }
      if (!farmer.route.length && e.outsideIds.every(id => !e.routes.get(id)?.length)) { e.phase = "release"; e.elapsed = 0; }
   } else if (e.phase === "release") {
      farmer.animation = "idle";
      if (e.elapsed >= .25) {
         e.carried = false;
         const bed = e.beds.get(hidden.id)!;
         Object.assign(hidden, { x: bed.x, z: bed.z, height: bed.y });
         for (const bird of birds) setBirdAnimation(bird, "sleep");
         e.phase = "done";
      }
   }
}
