import { expect, it, vi } from "vitest";
vi.mock("../config/sandboxSizing", () => ({ sandboxDimensions: (o: { object: string }) =>
   o.object === "nesting-box" ? { width: .72, depth: .72, height: .18 }
      : o.object === "crop-cover" ? { width: 11.96, depth: 3.3, height: 1.3 }
         : o.object === "supply-system" ? { width: 4, depth: 1, height: 2 }
            : { width: 1, depth: 1, height: 1 } }));
import scenes from "../../data/scenarios.json";
import { buildCollisionWorld } from "./buildCollisionWorld";
import { createBird } from "./flock";
import { createRoutineState, initializeRoutines } from "./routines";
import { initializeEntities, stepEntities } from "./entityRoutine";
import type { Scenario } from "../../data/scenarioSchema";
import stages from "../../data/stages.json";
import controls from "../../data/scneraies.json";
import { stagesSchema, stageControls } from "../../data/stageSchema";
import { controlsDatabaseSchema } from "../../data/scenarioControls";
import { containsPoint } from "./collisions";

it("starts acquisition immediately and reveals the result after six seconds", () => {
   const scan = stagesSchema.parse(stages).scenarios.entities.find(stage => stage.entityRoutine === "scan")!;
   const profile = controlsDatabaseSchema.parse(controls).profiles.entities;
   expect(stageControls(profile, scan, 0).infrared).toBe("scanning");
   expect(stageControls(profile, scan, 0).scanDuration).toBe(6);
   expect(stageControls(profile, scan, 5.99).infrared).toBe("scanning");
   expect(stageControls(profile, scan, 6).infrared).toBe("result");
});

it("keeps four hens outside, preserves the search, and completes the rescue", () => {
 const scene = scenes.scenarios.find(s=>s.id==="main-3") as Scenario;
 const world = buildCollisionWorld(scene.objects)!;
 const birds = scene.objects.filter(o=>o.object==="chicken"||o.object==="duck").map(o=>createBird(o.id,{x:o.position[0],z:o.position[2]},.25 * o.size));
 let state = createRoutineState(); initializeRoutines(birds,new Map(),world,state);
 initializeEntities("search",scene.objects,birds,world,state);
 expect(birds.filter(b=>b.animation!=="sleep")).toHaveLength(4);
 const rooster = birds.find(b => scene.objects.some(o => o.id === b.id && o.variant === "rooster"))!;
 expect(Math.sin(rooster.yaw)).toBeLessThan(-.99);
 const hidden = birds.find(b=>b.id===state.entities!.hiddenId)!;
 const position = [hidden.x,hidden.z];
 for(let i=0;i<800;i++)stepEntities(birds,world,state,.025);
 expect([hidden.x,hidden.z]).toEqual(position);
 const previous=state;state=createRoutineState();initializeRoutines(birds,new Map(),world,state);
 initializeEntities("scan",scene.objects,birds,world,state,previous);
 expect(state.entities).toBe(previous.entities);
 const farmerPosition = [state.farmer!.x, state.farmer!.z];
 for(let i=0;i<800;i++)stepEntities(birds,world,state,.025);
 expect([state.farmer!.x, state.farmer!.z]).toEqual(farmerPosition);
 expect(state.farmer!.animation).toBe("tablet-standing");
 expect(state.entities!.phase).toBe("explore");
 expect(state.entities!.ready).toBe(false);
 const scan=state;state=createRoutineState();initializeRoutines(birds,new Map(),world,state);
 initializeEntities("rescue",scene.objects,birds,world,state,scan);
 const corralGate = world.gates!.find(g => g.id === state.farmer!.gateId)!;
 const size = corralGate.halfX / 1.5;
 const leaves = [-1.35, 1.35].map(hinge => ({ ...corralGate, halfX: .17 * size, halfZ: .675 * size,
    x: corralGate.x + hinge * size * Math.cos(corralGate.yaw) + .675 * size * Math.sin(corralGate.yaw),
    z: corralGate.z - hinge * size * Math.sin(corralGate.yaw) + .675 * size * Math.cos(corralGate.yaw) }));
 let crossed = false;
 for(let i=0;i<10000&&state.entities!.phase!=="done";i++) {
    stepEntities(birds,world,state,.025);
    const farmer = state.farmer!, gate = state.gates.get(corralGate.id)!;
    if (state.entities!.phase === "return") {
       if (containsPoint(corralGate, farmer, farmer.radius)) { crossed = true; expect(gate.progress).toBe(1); }
       expect(leaves.some(leaf => containsPoint(leaf, farmer, farmer.radius))).toBe(false);
    }
 }
 expect(crossed).toBe(true);
 expect(state.entities!.phase).toBe("done");
 expect(state.entities!.carried).toBe(false);
 expect(birds.every(b=>b.animation==="sleep")).toBe(true);
 expect(state.farmer!.x).toBeLessThan(world.gates!.find(g=>g.id===state.farmer!.gateId)!.x);
 const farmer = state.farmer!, doorway = world.gates!.find(g => g.id === farmer.gateId)!;
 expect(farmer.yaw).toBeCloseTo(Math.atan2(farmer.z - doorway.z, doorway.x - farmer.x));
});
