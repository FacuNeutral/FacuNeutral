import { expect, it, vi } from "vitest";
// Navigation tests use explicit box dimensions; they never load or test render models.
vi.mock("../config/sandboxSizing", () => ({ sandboxDimensions: (o: { object: string; variant?: string }) => {
   if (o.object === "nesting-box") return { width: .72, depth: .72, height: .18 };
   if (o.object === "crop-cover") return { width: 11.96, depth: 3.3, height: 1.3 };
   if (o.object === "supply-system") return { width: 4, depth: 1, height: 2 };
   return { width: 1, depth: 1, height: 1 };
} }));
import scenes from "../../data/scenarios.json";
import profilesJson from "../../data/entity-profiles.json";
import stagesJson from "../../data/stages.json";
import { entityProfilesSchema, stagesSchema } from "../../data/stageSchema";
import type { SceneObject } from "../../data/scenarioSchema";
import { buildCollisionWorld } from "./buildCollisionWorld";
import { createBird } from "./flock";
import { createRoutineState, initializeFarmerRoutine, initializeRoutines, stepRoutines } from "./routines";
import { isBird } from "./stageRuntime";

it("disperses all nine birds through the real corral gate and closes it after departure", () => {
   const objects = scenes.scenarios.find(s => s.id === "main-3")!.objects as SceneObject[];
   const world = buildCollisionWorld(objects)!;
   expect(world.restAreas).toHaveLength(1);
   expect(world.restAreas[0].beds).toHaveLength(8);
   expect(world.colliders.some(c => objects.some(o => o.object === "nesting-box" && o.id === c.id))).toBe(false);
   const profiles = entityProfilesSchema.parse(profilesJson);
   const birds = objects.filter(isBird).map(o => createBird(o.id, { x: o.position[0], z: o.position[2] }, o.size * profiles.profiles.bird.radius));
   const config = new Map(birds.map(b => [b.id, profiles.profiles.bird]));
   const stage = stagesSchema.parse(stagesJson).scenarios.system[1];
   const routine = stage.birdRoutine!;
   const state = createRoutineState();
   initializeRoutines(birds, config, world, state, routine);
   const farmer = objects.find(o => o.object === "farmer")!;
   initializeFarmerRoutine(farmer, stage, world, state);
   const starts = birds.map(b => [b.x, b.z]);
   let herdingSeconds = 0;
   const arrived = new Set<string>();
   for (let frame = 0; frame < 12000 && arrived.size < birds.length; frame++) {
      const { phase, x, z } = state.farmer;
      if (phase === "herding") herdingSeconds += .025;
      stepRoutines(birds, config, world, state, .025);
      if (phase === "herding" && state.farmer.phase === "herding") {
         const travel = Math.hypot(state.farmer.x - x, state.farmer.z - z);
         expect(travel).toBeGreaterThan(0);
         expect(travel).toBeLessThan(stage.farmerRoutine!.speed * .025);
      }
      if (state.farmer.phase === "exit") expect(state.farmer.animation).toBe("walk");
      if (state.farmer.phase === "approach") expect(state.gates.get(state.farmer.gateId).progress).toBe(0);
      if (["approach", "herding"].includes(state.farmer.phase)) expect(birds.map(b => [b.x, b.z])).toEqual(starts);
      for (const b of birds) if (!b.routine) arrived.add(b.id);
   }
   expect(arrived.size, JSON.stringify(birds.map(b => ({ id: b.id, x: b.x, z: b.z, routine: b.routine })))).toBe(9);
   for (let frame = 0; frame < 100; frame++) stepRoutines(birds, config, world, state, .025);
   expect(state.gates.get(world.restAreas[0].gateId).progress).toBe(0);
   expect(herdingSeconds).toBeCloseTo(1);
   expect(state.farmer.phase).toBe("waiting");
   expect([state.farmer.x, state.farmer.z, state.farmer.yaw]).toEqual([farmer.position[0], farmer.position[2], farmer.rotation * Math.PI / 180]);
   for (let frame = 0; frame < 6000; frame++) stepRoutines(birds, config, world, state, .025);
   expect(state.farmer.phase).toBe("waiting");
   // Sleeping profiles still reserve only the eight available beds.
   const bedtime = new Map(birds.map(b => [b.id, profiles.profiles["bird-sleep"]]));
   for (let frame = 0; frame < 10000 && birds.filter(b => b.routine?.kind === "sleep" && b.routine.arrived).length < 8; frame++) stepRoutines(birds, bedtime, world, state, .025);
   expect(birds.filter(b => b.routine?.arrived && b.animation === "sleep")).toHaveLength(8);
   expect(new Set(birds.filter(b => b.routine).map(b => b.routine.bedId)).size).toBe(8);
});
