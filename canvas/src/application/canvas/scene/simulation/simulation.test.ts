import { describe, expect, it } from "vitest";
import { isFree, movePoint, type CollisionWorld } from "./collisions";
import { createBird, stepFlock } from "./flock";
import { stageControls, stagesSchema, entityProfilesSchema } from "../../data/stageSchema";
import { controlsDatabaseSchema } from "../../data/scenarioControls";
import stagesJson from "../../data/stages.json";
import profilesJson from "../../data/entity-profiles.json";
import controlsJson from "../../data/scneraies.json";
import story from "../../data/environment-story.json";
import { entitySettings } from "./stageRuntime";
import type { SceneObject } from "../../data/scenarioSchema";

const world: CollisionWorld = { bounds: { minX: -10, maxX: 10, minZ: -10, maxZ: 10 }, colliders: [
   { id: "wall", x: 0, z: 0, y: 0, yaw: 0, halfX: .1, halfZ: 6, height: 1 },
   { id: "rotated", x: 5, z: 5, y: 0, yaw: Math.PI / 4, halfX: 1, halfZ: .2, height: 1 },
] };
const profiles = entityProfilesSchema.parse(profilesJson);
describe("farm simulation", () => {
   it("does not tunnel through thin walls at large movement distances", () => {
      const result = movePoint({ x: -4, z: 0 }, { x: 4, z: 0 }, .3, world);
      expect(result.blocked).toBe(true); expect(result.x).toBeLessThan(-.39);
      expect(isFree(result, .3, world)).toBe(true);
   });
   it("keeps radius clear of rotated obstacles and outer boundaries", () => {
      let point = { x: 8, z: 8 };
      for (let i = 0; i < 200; i++) {
         point = movePoint(point, { x: point.x - .06, z: point.z - .06 }, .4, world);
         expect(isFree(point, .4, world)).toBe(true);
      }
      expect(movePoint({ x: 9, z: 0 }, { x: 20, z: 0 }, .4, world).x).toBeLessThanOrEqual(9.6);
   });
   it("runs ten minutes without crossing walls and uses all natural states", () => {
      const birds = [createBird("a", { x: -4, z: 0 }, .3), createBird("b", { x: -4.1, z: .1 }, .3)];
      const config = new Map(birds.map(b => [b.id, profiles.profiles.bird]));
      const states = new Set<string>(); let meetings = 0;
      for (let frame = 0; frame < 36000; frame++) {
         stepFlock(birds, config, world, 1 / 60);
         for (const bird of birds) { expect(isFree(bird, bird.radius, world)).toBe(true); states.add(bird.animation); if (bird.meeting !== undefined) meetings++; }
      }
      expect(states).toEqual(new Set(["idle", "walk", "peck", "flap"]));
      expect(meetings).toBeGreaterThan(0);
      expect(Math.hypot(birds[0].x - birds[1].x, birds[0].z - birds[1].z)).toBeGreaterThan(.6);
   });
   it("inherits current scenario values and applies zero/false overrides and timed changes", () => {
      const base = controlsDatabaseSchema.parse(controlsJson).profiles.system;
      const stage = stagesSchema.parse(stagesJson).scenarios.system[1];
      const custom = { ...stage, overrides: { fog: 0, cameraMotion: false }, events: [
         { kind: "environment" as const, at: 10, values: { weather: "rainy" as const } },
         { kind: "environment" as const, at: 5, values: { weather: "overcast" as const } },
      ] };
      expect(stageControls(base, custom, 0)).toMatchObject({ fog: 0, cameraMotion: false, hour: base.hour });
      expect(stageControls({ ...base, hour: 7 }, custom, 6)).toMatchObject({ hour: 7, weather: "overcast" });
      expect(stageControls(base, custom, 11).weather).toBe("rainy");
      expect(stageControls(base, stage, 0)).toEqual(base);
   });
   it("keeps the introduction and both connectivity stages aligned with the story", () => {
      const stages = stagesSchema.parse(stagesJson).scenarios.system;
      const system = story.scenarios.find(s => s.id === "system")!;
      expect(stages.map(stage => [stage.id, stage.scene])).toEqual([
         ["introduction", false], ["running", true], ["connected-apps", true],
      ]);
      expect(system.steps.map(step => step.id)).toEqual(stages.map(stage => stage.id));
      expect(system.steps.map(step => step.nextStepId)).toEqual(["running", "connected-apps", null]);
   });
   it("resolves entity profiles and applies only elapsed entity events", () => {
      const o = { id: "hen-1", object: "chicken", position: [0, 0, 0] } as SceneObject;
      const stage = { ...stagesSchema.parse(stagesJson).scenarios.system[1], events: [
         { kind: "entity" as const, at: 5, target: "hen-1", profile: "farmer", position: [1, 0, 2] as [number, number, number] },
      ] };
      expect(entitySettings(o, profiles, stage, 4).profile.mode).toBe("bird");
      expect(entitySettings(o, profiles, stage, 5)).toMatchObject({ position: [1, 0, 2], profile: { mode: "stationary" } });
   });
});
