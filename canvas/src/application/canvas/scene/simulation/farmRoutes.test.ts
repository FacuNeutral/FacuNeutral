import { expect, it, vi } from "vitest";
import { containsPoint, isFree } from "./collisions";
// Navigation tests use explicit box dimensions; they never load or test render models.
vi.mock("../config/sandboxSizing", () => ({ sandboxDimensions: (o: { object: string; variant?: string }) => {
   if (o.object === "nesting-box") return { width: .72, depth: .72, height: .18 };
   if (o.object === "crop-cover") return { width: 11.96, depth: 3.3, height: 1.3 };
   if (o.object === "supply-system") return { width: 4, depth: 1, height: 2 };
   if (o.object === "chicken") return o.variant === "rooster"
      ? { width: .65, depth: .35, height: .60 } : { width: .45 * .614 / .95, depth: .45 * .894 / .95, height: .45 };
   if (o.object === "duck") return { width: .6 * 10026 / 14599, depth: .6 * 16383 / 14599, height: .6 };
   if (o.object === "chicken") return o.variant === "rooster"
      ? { width: .65, depth: .35, height: .60 } : { width: .45 * .614 / .95, depth: .45 * .894 / .95, height: .45 };
   if (o.object === "duck") return { width: .6 * 10026 / 14599, depth: .6 * 16383 / 14599, height: .6 };
   return { width: 1, depth: 1, height: 1 };
} }));
import scenes from "../../data/scenarios.json";
import profilesJson from "../../data/entity-profiles.json";
import stagesJson from "../../data/stages.json";
import { entityProfilesSchema, stageControls, stagesSchema } from "../../data/stageSchema";
import { controlsDatabaseSchema } from "../../data/scenarioControls";
import controlsJson from "../../data/scneraies.json";
import type { SceneObject } from "../../data/scenarioSchema";
import { buildCollisionWorld } from "./buildCollisionWorld";
import { createBird } from "./flock";
import { continueStormShelter, createRoutineState, farmerInsideCorral, initializeFarmerRoutine, initializeRoutines, initializeStormRoutine, stepRoutines } from "./routines";
import { applyStageEntities, isBird } from "./stageRuntime";
import { initializeSupplies, stepSupplies } from "./supplyRoutine";
import { PRESS_TRANSITION_SECONDS } from "../../objects/entities/farmer/Farmer.types";
import story from "../../data/environment-story.json";
import type { Scenario } from "../../data/scenarioSchema";

it.each([6, 18, 45])("shelters the entire flock after %i seconds of scouting", scoutSeconds => {
   const profiles = entityProfilesSchema.parse(profilesJson);
   const base = controlsDatabaseSchema.parse(controlsJson).profiles.storm;
   const [scout, herd, shelter] = stagesSchema.parse(stagesJson).scenarios.storm;
   expect(story.scenarios.find(entry => entry.id === "storm")?.steps.map(step => step.id)).toEqual([scout.id, herd.id, shelter.id]);
   expect(stageControls(base, scout, 5.99).weather).toBe("clear");
   expect(stageControls(base, scout, 6).weather).toBe("overcast");
   expect(stageControls(base, scout, 6).portraitEvent).toBe("wind-soft");
   expect(stageControls(base, herd, 0).windMode).toBe("gale");
   expect(stageControls(base, herd, 7)).toMatchObject({ weather: "drizzle", portraitCharacter: "storm-farmer", portraitEvent: "wind" });
   expect(stageControls(base, shelter)).toMatchObject({ weather: "hailstorm", portraitCharacter: "farmer", portraitAnimation: "none", portraitEvent: "feathers" });

   const scene = scenes.scenarios.find(s => s.id === "main-3") as Scenario;
   const objects = applyStageEntities(scene, profiles, scout).objects;
   const world = buildCollisionWorld(objects)!;
   const corral = world.gates!.find(g => g.id === world.restAreas![0].gateId)!;
   const farmer = objects.find(o => o.object === "farmer");
   const birds = objects.filter(isBird).map(o => createBird(o.id, { x: o.position[0], z: o.position[2] }, o.size * profiles.profiles.bird.radius));
   const config = new Map(birds.map(bird => [bird.id, profiles.profiles.bird]));
   const begin = (mode: "scout" | "herd" | "shelter", previous?: ReturnType<typeof createRoutineState>) => {
      const state = createRoutineState();
      initializeRoutines(birds, config, world, state);
      initializeStormRoutine(mode, farmer, birds, world, state, previous);
      return state;
   };
   const forecast = begin("scout");
   expect(forecast.farmer).toMatchObject({ animation: "tablet-walk" });
   expect(forecast.farmer!.x).toBeGreaterThan(world.bounds.maxX);
   expect(birds.every(bird => bird.x > corral.x && isFree(bird, bird.radius, world))).toBe(true);
   for (let frame = 0; frame < scoutSeconds * 40; frame++) stepRoutines(birds, config, world, forecast, .025);
   expect(forecast.farmer).toMatchObject({ animation: "tablet-standing", phase: "waiting" });
   expect(forecast.farmer!.x).toBeLessThan(world.bounds.maxX);
   const gathering = begin("herd", forecast);
   const gate = gathering.gates.get(corral.id)!;
   const hopped = new Set<string>();
   let entered = false;
   expect(farmerInsideCorral(gathering, world)).toBe(false);
   for (let frame = 0; frame < 2400; frame++) {
      stepRoutines(birds, config, world, gathering, .025);
      if (!entered && farmerInsideCorral(gathering, world)) {
         entered = true;
         expect(gathering.farmer?.phase).toBe("herding");
         expect(gate.progress).toBe(1);
         continueStormShelter(gathering, world);
      }
      for (const bird of birds) {
         if (bird.clickTime !== undefined) hopped.add(bird.id);
         if (gate.departureComplete) expect(bird.x + bird.radius).toBeLessThan(corral.x);
      }
   }
   expect(entered).toBe(true);
   expect(hopped.size).toBeGreaterThan(0);
   expect(hopped.size).toBeLessThan(birds.length);
   expect(gathering.farmer).toMatchObject({ animation: "idle", phase: "waiting" });
   expect(birds.filter(bird => bird.routine)).toEqual([]);
   expect(gate).toMatchObject({ progress: 0, departureComplete: true });
   const positions = birds.map(({ x, z }) => [x, z]);
   const directShelter = begin("shelter", gathering);
   expect(directShelter.gates.get(corral.id)?.progress).toBe(0);
   for (const state of [gathering, directShelter]) {
      const { x, z, yaw } = state.farmer!;
      const distance = Math.hypot(corral.x - x, corral.z - z);
      expect(Math.cos(yaw)).toBeCloseTo((corral.x - x) / distance);
      expect(-Math.sin(yaw)).toBeCloseTo((corral.z - z) / distance);
   }
   expect(birds.map(({ x, z }) => [x, z])).toEqual(positions);
});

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

it("refills both supplies and gives each bird eight seconds at its assigned bench", () => {
   const profiles = entityProfilesSchema.parse(profilesJson);
   const stages = stagesSchema.parse(stagesJson).scenarios.supplies;
   const scene = scenes.scenarios.find(s => s.id === "main-3") as Scenario;
   const objects = applyStageEntities(scene, profiles, stages[0]).objects;
   const world = buildCollisionWorld(objects)!;
   const birds = objects.filter(isBird).map(o => createBird(o.id, { x: 0, z: 0 }, o.size * profiles.profiles.bird.radius));
   expect(story.scenarios[0].nextScenarioId).toBe("supplies");
   expect(story.scenarios[1].steps.map(step => step.id)).toEqual(stages.map(stage => stage.id));
   const birdProfiles = new Map(birds.map(bird => [bird.id, profiles.profiles.bird]));
   const [empty, refill] = stages.map(stage => stage.supplyRoutine);
   const start = initializeSupplies(empty!, objects, birds, world)!;
   expect(start.farmer.animation).toBe("tablet");
   expect([start.cornLevel, start.waterLevel]).toEqual([0, 0]);

   const supplies = initializeSupplies(refill!, objects, birds, world)!;
   expect(supplies.gateId).toBeTruthy();
   expect(supplies.opening).toBe(0);
   expect(supplies.route.length).toBeGreaterThan(0);
   let holdSeconds = 0;
   const cornEaters = new Set<string>();
   const drank = new Set<string>();
   const mounted = new Map<string, number>();
   const departed = new Set<string>();
   const explored = new Set<string>();
   for (let frame = 0; frame < 1600; frame++) {
      if (supplies.farmer.animation === "press-water" && supplies.elapsed >= PRESS_TRANSITION_SECONDS && supplies.waterLevel < 1) holdSeconds += .025;
      stepSupplies(supplies, birds, birdProfiles, .025);
      if (supplies.waterLevel > 0) expect(supplies.cornLevel).toBe(1);
      birds.forEach((bird, index) => {
         const slot = supplies.flock[index];
         if (slot.mode === "feed" && bird.animation === "peck") cornEaters.add(bird.id);
         if (slot.mode === "water" && bird.animation === "peck") drank.add(bird.id);
         if (slot.mode !== "free" && bird.animation === "peck" && !mounted.has(bird.id)) {
            expect(slot.mode === "water" ? supplies.waterLevel : supplies.cornLevel).toBeGreaterThan(0);
            mounted.set(bird.id, frame);
         }
         if (slot.mode === "free" && !departed.has(bird.id)) {
            expect((frame - mounted.get(bird.id)!) * .025).toBeCloseTo(8, 5);
            expect(slot.exitRoute!.length).toBeGreaterThan(2);
            const destination = slot.exitRoute!.at(-1)!;
            const landing = slot.exit!.landing;
            expect(Math.hypot(destination.x - landing.x, destination.z - landing.z)).toBeGreaterThan(1);
            departed.add(bird.id);
         }
         const bench = supplies.roamingWorld.colliders.find(box => box.id === `${drank.has(bird.id) ? supplies.waterId : supplies.cornId}:bench`)!;
         if (slot.mode === "free" && bird.height < slot.height) {
            expect(containsPoint(bench, bird, bird.radius)).toBe(false);
         }
         if (slot.mode === "free" && bird.height === 0) {
            expect(isFree(bird, bird.radius, supplies.roamingWorld)).toBe(true);
         }
         const exit = slot.exit?.landing ?? slot.entry;
         if (slot.mode === "free" && bird.height === 0 && !slot.exitRoute?.length &&
            Math.hypot(bird.x - exit.x, bird.z - exit.z) > .25) explored.add(bird.id);
      });
   }
    expect(holdSeconds).toBeCloseTo(2, 1);
   expect(cornEaters.size).toBe(Math.ceil(birds.length / 2));
   expect(drank.size).toBe(Math.floor(birds.length / 2));
   expect([...cornEaters].filter(id => drank.has(id))).toEqual([]);
   expect(departed.size).toBe(birds.length);
   expect(explored.size).toBe(birds.length);
   expect(supplies.phase).toBe("done");
   expect(supplies.farmer).toMatchObject({ ...start.garden, animation: "idle" });
});
