import { expect, it, vi } from "vitest";
vi.mock("../config/sandboxSizing", () => ({ sandboxDimensions: (o: { object: string }) => o.object === "nesting-box" ? {width:.72, depth:.72, height:.18} : {width:1,depth:1,height:1} }));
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

it("starts acquisition after four seconds and reveals the result after acquisition", () => {
   const scan = stagesSchema.parse(stages).scenarios.entities.find(stage => stage.entityRoutine === "scan")!;
   const profile = controlsDatabaseSchema.parse(controls).profiles.entities;
   expect(stageControls(profile, scan, 3.99).infrared).toBe("off");
   expect(stageControls(profile, scan, 4).infrared).toBe("scanning");
   expect(stageControls(profile, scan, 7.99).infrared).toBe("scanning");
   expect(stageControls(profile, scan, 8).infrared).toBe("result");
});

it("keeps four hens outside, preserves the search, and completes the rescue", () => {
 const scene = scenes.scenarios.find(s=>s.id==="main-3") as Scenario;
 const world = buildCollisionWorld(scene.objects)!;
 const birds = scene.objects.filter(o=>o.object==="chicken"||o.object==="duck").map(o=>createBird(o.id,{x:o.position[0],z:o.position[2]},.25 * o.size));
 let state = createRoutineState(); initializeRoutines(birds,new Map(),world,state);
 initializeEntities("search",scene.objects,birds,world,state);
 expect(birds.filter(b=>b.animation!=="sleep")).toHaveLength(4);
 const hidden = birds.find(b=>b.id===state.entities!.hiddenId)!;
 const position = [hidden.x,hidden.z];
 for(let i=0;i<800;i++)stepEntities(birds,world,state,.025);
 expect([hidden.x,hidden.z]).toEqual(position);
 const previous=state;state=createRoutineState();initializeRoutines(birds,new Map(),world,state);
 initializeEntities("scan",scene.objects,birds,world,state,previous);
 expect(state.entities).toBe(previous.entities);
 for(let i=0;i<6000&&!state.entities!.ready;i++)stepEntities(birds,world,state,.025);
 expect(state.entities!.ready).toBe(true);
 const scan=state;state=createRoutineState();initializeRoutines(birds,new Map(),world,state);
 initializeEntities("rescue",scene.objects,birds,world,state,scan);
 for(let i=0;i<10000&&state.entities!.phase!=="done";i++)stepEntities(birds,world,state,.025);
 expect(state.entities!.phase).toBe("done");
 expect(state.entities!.carried).toBe(false);
 expect(birds.every(b=>b.animation==="sleep")).toBe(true);
 expect(state.farmer!.x).toBeLessThan(world.gates!.find(g=>g.id===state.farmer!.gateId)!.x);
});
