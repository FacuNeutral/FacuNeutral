import { describe, expect, it } from "vitest";
import { containsPoint, movePoint, type CollisionWorld } from "./collisions";
import { createBird, startBirdJumps, stepFlock } from "./flock";
import { createRoutineState, initializeRoutines, stepRoutines, toggleRoutineGate } from "./routines";
import { entityProfilesSchema } from "../../data/stageSchema";
import profilesJson from "../../data/entity-profiles.json";
import { findRoute } from "./navigation";

const profiles = entityProfilesSchema.parse(profilesJson);
function fixture(): CollisionWorld {
   const rest = { id: "rest", kind: "rest" as const, x: -7, z: 0, yaw: 0, halfX: .7, halfZ: 2.4, y: 0, height: .4 };
   const gate = { id: "door", kind: "gate" as const, x: 0, z: 0, yaw: Math.PI / 2, halfX: 1.5, halfZ: .12, y: 0, height: 1 };
   return { bounds: { minX: -10, maxX: 10, minZ: -5, maxZ: 5 }, gates: [gate],
      colliders: [rest, gate, ...[-3.25, 3.25].map(z => ({ id: `wall:${z}`, x: 0, z, yaw: Math.PI / 2, halfX: 1.75, halfZ: .12, y: 0, height: 1 }))],
      restAreas: [{ collider: rest, gateId: gate.id, beds: [-1.5, 0, 1.5].map((z, i) => ({ id: `bed:${i}`, x: -7, z, y: .2 })) }],
   };
}
describe("rest area access and programmed routines", () => {
   it("lets an existing occupant leave the entire area, then blocks re-entry", () => {
      const world = fixture(), exiting = new Set(["rest"]);
      const out = movePoint({ x: -7, z: 0 }, { x: -5, z: 0 }, .3, world, { exiting });
      expect(out.x).toBeCloseTo(-5);
      expect(containsPoint(world.restAreas[0].collider, out, .3)).toBe(false);
      const back = movePoint(out, { x: -7, z: 0 }, .3, world);
      expect(back.x).toBeGreaterThan(-6);
      expect(movePoint(out, { x: -7, z: 0 }, .3, world, { rest: true }).x).toBeCloseTo(-7);
   });
   it("finds a path through the gate instead of walking through the corral wall", () => {
      const world = fixture();
      const route = findRoute({ x: 5, z: 3 }, { x: -7, z: -1.5 }, .3, world, { rest: true, gates: true });
      expect(route.length).toBeGreaterThan(1);
      expect(route.some(p => Math.abs(p.z) < 1.2)).toBe(true);
   });
   it("starts sleeping for three seconds and reaches distinct garden destinations after the gate opens", () => {
      const world = fixture(), birds = [0, 1, 2].map(i => createBird(`hen:${i}`, { x: 4, z: i * 1.5 - 1.5 }, .3));
      const config = new Map(birds.map(b => [b.id, profiles.profiles.bird]));
      const state = createRoutineState();
      const gardenPoints: Record<string, [number, number]> = Object.fromEntries(birds.map((b, i) => [b.id, [4, i * 2 - 2]]));
      initializeRoutines(birds, config, world, state, { kind: "wake-and-disperse", sleepSeconds: 3, departureSpacing: 1.6, gardenPoints });
      const starts = birds.map(b => [b.x, b.z]);
      expect(new Set(birds.map(b => b.routine.bedId)).size).toBe(3);
      for (let i = 0; i < 179; i++) stepRoutines(birds, config, world, state, 1 / 60);
      expect(birds.map(b => [b.x, b.z])).toEqual(starts);
      expect(birds.every(b => b.animation === "sleep")).toBe(true);
      expect(state.gates.get("door").progress).toBe(0);
      const arrived = new Set<string>();
      for (let i = 0; i < 9000 && arrived.size < birds.length; i++) {
         stepRoutines(birds, config, world, state, 1 / 60);
         for (const bird of birds) {
            if (Math.abs(bird.x) < .5) expect(state.gates.get("door").progress).toBe(1);
            if (!bird.routine && !arrived.has(bird.id)) {
               expect(Math.hypot(bird.x - gardenPoints[bird.id][0], bird.z - gardenPoints[bird.id][1])).toBeLessThan(.15);
               arrived.add(bird.id);
            }
         }
      }
      expect(arrived.size, JSON.stringify(birds.map(b => ({ id: b.id, x: b.x, z: b.z, routine: b.routine })))).toBe(3);
      for (let i = 0; i < 120; i++) stepRoutines(birds, config, world, state, 1 / 60);
      expect(state.gates.get("door").progress).toBe(0);
      toggleRoutineGate(state, "door", 1);
      toggleRoutineGate(state, "door", 1);
      for (let i = 0; i < 60; i++) stepRoutines(birds, config, world, state, 1 / 60);
      expect(state.gates.get("door").progress).toBe(1);
      // Even a manually reopened door cannot bring a departed bird back inside.
      const bird = birds[0]; bird.x = 1; bird.z = 0; bird.yaw = -Math.PI / 2;
      bird.animation = "walk"; bird.remaining = 10; bird.social = 100; bird.rare = 100;
      for (let i = 0; i < 90; i++) stepRoutines(birds, config, world, state, 1 / 60);
      expect(bird.x).toBeGreaterThan(.4);
      toggleRoutineGate(state, "door");
      for (let i = 0; i < 60; i++) stepRoutines(birds, config, world, state, 1 / 60);
      expect(state.gates.get("door").progress).toBe(0);
   });
   it("reserves the nearest free bed once and sleeps only after reaching it", () => {
      const world = fixture(), birds = [createBird("a", { x: 4, z: 2 }, .3), createBird("b", { x: 5, z: 2 }, .3)];
      const config = new Map(birds.map(b => [b.id, profiles.profiles["bird-sleep"]]));
      const state = createRoutineState();
      initializeRoutines(birds, config, world, state);
      stepRoutines(birds, config, world, state, 1 / 60);
      expect(birds[0].routine.bedId).toBe("bed:2");
      expect(birds[1].routine.bedId).toBe("bed:1");
      for (let i = 0; i < 9000; i++) stepRoutines(birds, config, world, state, 1 / 60);
      expect(birds.every(b => b.routine?.arrived && b.animation === "sleep"), JSON.stringify(birds.map(b => [b.x, b.z, b.routine]))).toBe(true);
      expect(state.reservations.size).toBe(2);
   });
   it("keeps the profile route unchanged by click reactions and finishes the scheduled two-jump interval", () => {
      const world = fixture(), bird = createBird("a", { x: 4, z: 0 }, .3);
      const config = new Map([[bird.id, profiles.profiles.bird]]);
      bird.remaining = 100; bird.animation = "walk"; bird.yaw = 0; bird.clickTime = 0;
      stepFlock([bird], config, world, .025);
      expect(bird.x).toBe(4); expect(bird.z).toBeGreaterThan(0); expect(bird.yaw).toBe(0);
      const takeoffZ = bird.z;
      startBirdJumps(bird);
      for (let i = 0; i < 49; i++) {
         stepFlock([bird], config, world, .025); expect(bird.animation).toBe("flap");
         if (i === 24) expect(bird.z).toBeGreaterThan(takeoffZ);
      }
      stepFlock([bird], config, world, .025);
      expect(bird.animation).toBe("walk");
      const start = { x: bird.x, z: bird.z }, yaw = bird.yaw;
      for (let i = 0; i < 20; i++) stepFlock([bird], config, world, .025);
      expect((bird.x - start.x) * Math.sin(yaw) + (bird.z - start.z) * Math.cos(yaw)).toBeGreaterThan(.1);
   });
   it("moves a stationary pecking bird forward after a clicked hop lands", () => {
      const bird = createBird("clicked", { x: 4, z: 0 }, .3);
      const config = new Map([[bird.id, profiles.profiles.bird]]);
      bird.animation = "peck"; bird.remaining = 20; bird.clickTime = 0; bird.yaw = Math.PI / 2;
      for (let i = 0; i < 35; i++) stepFlock([bird], config, fixture(), .025);
      expect(bird.clickTime).toBeUndefined();
      expect(bird.animation).toBe("walk");
      expect(bird.x).toBeGreaterThan(4.1);
      expect(bird.z).toBeCloseTo(0);
   });
});
