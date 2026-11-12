import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Edges } from "@react-three/drei";
import { Group, MathUtils, Mesh, OrthographicCamera, Vector3, type Material } from "three";
import type { OrbitControls } from "three-stdlib";
import type { SceneObject } from "../../data/scenarioSchema";
import type { ChickenAnimation } from "../../objects/entities/chicken/Chicken.types";
import { BirdMotionClock } from "../../shared/birdAnimation";
import Chicken from "../../objects/entities/chicken/Chicken";
import Rooster from "../../objects/entities/chicken/Rooster";
import Duck from "../../objects/entities/duck/Duck";
import Farmer from "../../objects/entities/farmer/Farmer";
import { SUPPLY_WALK_RATE, type FarmerAnimation } from "../../objects/entities/farmer/Farmer.types";
import { resolvedAnimation } from "../../shared/editorAnimations";
import { sandboxDimensions, sandboxScale } from "../config/sandboxSizing";
import { useLoadingSession, useScenePreparing } from "../../core/loadingContext";
import { INITIAL_ZOOM } from "../../core/CanvasViewport";
import { actorCoverage, advanceStage, stagePlaybackRate, useStages } from "../../state/stagesStore";
import { buildCollisionWorld } from "./buildCollisionWorld";
import { containsPoint, projectPoint } from "./collisions";
import { createBird } from "./flock";
import { entitySettings, isBird } from "./stageRuntime";
import { continueStormShelter, createRoutineState, farmerInsideCorral, initializeFarmerRoutine, initializeRoutines, initializeStormRoutine, stepRoutines, toggleRoutineGate, updateRoutineProfiles } from "./routines";

import { initializeEntities, stepEntities } from "./entityRoutine";
import { SimulationContext, type SimulationState } from "./simulationContext";
import { initializeSupplies, stepSupplies, type SupplyRoutine } from "./supplyRoutine";

function entityScanHasResult() {
   const state = useStages.getState();
   const stage = state.database.scenarios.entities.find(entry => entry.id === state.active.stage);
   return state.active.scenario === "entities" && !!stage?.events.some(event => event.kind === "environment" && event.values.infrared === "result" && event.at <= state.elapsed);
}

/** Scene adapters update a stable runtime; event changes never recreate moving actors. */
export function Simulation({ objects, enabled, children }: { objects: SceneObject[]; enabled: boolean; children: ReactNode }) {
   const profilesDb = useStages(s => s.profiles), cycle = useStages(s => s.cycle);
   const show = useStages(s => s.showColliders);
   const preparing = useScenePreparing();
   const loading = useLoadingSession();
   const geometryKey = JSON.stringify(objects.map(o => [o.id, o.object, o.variant, o.position, o.rotation, o.size, o.open]));
   const eventBoundary = useStages(s => {
      const stage = s.database.scenarios[s.active.scenario].find(stage => stage.id === s.active.stage);
      return stage?.events.filter(e => e.kind === "entity" && e.at <= s.elapsed).length ?? 0;
   });
   const world = useMemo(() => buildCollisionWorld(objects), [geometryKey]); // eslint-disable-line react-hooks/exhaustive-deps
   const [state] = useState<SimulationState>(() => ({ birds: [], profiles: new Map(), routine: createRoutineState(), cycle: -1, actorCycle: -1 }));
   useEffect(() => {
      if (!import.meta.env.DEV || !enabled) return;
      const bridge = {
         farmer: () => state.routine.supplies?.farmer ?? state.routine.farmer,
         supplies: () => state.routine.supplies,
         snapshot: () => ({ time: state.routine.time, birds: state.birds.map(b => ({ id: b.id, x: b.x, z: b.z, yaw: b.yaw, animation: b.animation, animationTime: b.animationTime, clickTime: b.clickTime, routine: b.routine, radius: b.radius })), gates: [...state.routine.gates].map(([id, pose]) => ({ id, ...pose })), restAreas: state.world?.restAreas }),
      };
      Object.assign(window, { __farmSimulation: bridge });
      return () => { if (window["__farmSimulation"] === bridge) delete window["__farmSimulation"]; };
   }, [state, enabled]);
   useLayoutEffect(() => {
      state.world = world;
      if (!enabled || !world) return;
      const settings = useStages.getState();
      const stage = settings.database.scenarios[settings.active.scenario].find(s => s.id === settings.active.stage);
      const old = new Map((state.routine.supplies && !stage?.supplyRoutine ? [] : state.birds).map(b => [b.id, b]));
      state.profiles.clear();
      state.birds = objects.filter(isBird).flatMap(o => {
         const resolved = entitySettings(o, profilesDb, stage, settings.elapsed);
         if (!resolved.profile) return [];
         const profile = resolved.animation ? { ...resolved.profile, mode: "stationary" as const, animation: resolved.animation } : resolved.profile;
         const [x, , z] = o.position;
         if (x < world.bounds.minX || x > world.bounds.maxX || z < world.bounds.minZ || z > world.bounds.maxZ) return [];
         const radius = profile.radius * o.size;
         let bird = old.get(o.id);
         if (!bird) {
            const exiting = new Set((world.restAreas ?? []).filter(a => containsPoint(a.collider, { x, z }, radius)).map(a => a.collider.id));
            bird = createBird(o.id, projectPoint({ x, z }, radius, world, { exiting, gates: true }), radius);
            bird.exiting = exiting;
         }
         bird.radius = radius;
         const command = resolved.position ? `${cycle}:${resolved.position.join(",")}` : undefined;
         if (command && bird.commandPosition !== command) {
            const p = projectPoint({ x: resolved.position[0], z: resolved.position[2] }, radius, world, { rest: profile.mode === "sleep" || profile.animation === "sleep", gates: true });
            bird.x = p.x; bird.z = p.z; bird.routine = undefined;
            bird.height = 0;
         }
         bird.commandPosition = command;
         state.profiles.set(o.id, profile);
         return [bird];
      });
      if (state.cycle !== cycle) {
         const previous = state.routine;
         if (stage?.stormRoutine === "shelter" && previous.storm === "herd" && farmerInsideCorral(previous, world)) {
            // Weather and dialogue change at the threshold while the flock and gate finish their routine.
            continueStormShelter(previous, world);
         } else {
            if (!(stage?.entityRoutine && previous.entities)) state.actorCycle = cycle;
            state.routine = createRoutineState();
            initializeRoutines(state.birds, state.profiles, world, state.routine, stage?.birdRoutine);
            if (stage?.airQualityShot) {
               state.routine.gatesLocked = true;
               for (const gate of state.routine.gates.values()) { gate.progress = 0; gate.requested = false; }
            }
            const farmer = objects.find(o => o.object === "farmer");
            if (stage?.entityRoutine) initializeEntities(stage.entityRoutine, objects, state.birds, world, state.routine, previous);
            if (stage?.supplyRoutine) state.routine.supplies = initializeSupplies(stage.supplyRoutine, objects, state.birds, world);
            if (stage?.stormRoutine) initializeStormRoutine(stage.stormRoutine, farmer, state.birds, world, state.routine, previous);
            else if (stage && !stage.entityRoutine) initializeFarmerRoutine(farmer, stage, world, state.routine);
         }
         state.cycle = cycle;
      }
      if (!state.routine.entities) updateRoutineProfiles(state.birds, state.profiles, world, state.routine);
   // Authored transforms are keyed above; the stable runtime survives timeline and profile changes.
   // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [state, world, enabled, profilesDb, cycle, eventBoundary]);
   const accumulator = useRef(0);
   useFrame((_, delta) => {
      const settings = useStages.getState();
      if (!enabled || preparing || loading?.ready === false || !settings.playing || document.hidden || !state.world) return;
      const stage = settings.database.scenarios[settings.active.scenario].find(s => s.id === settings.active.stage);
      if (!stage?.scene || settings.cycle !== state.cycle) return;
      const dt = Math.min(delta, .1) * stagePlaybackRate(settings.active.scenario);
      for (let remaining = dt; remaining > 1e-8; remaining -= .025) {
         const step = Math.min(.025, remaining);
         if (state.routine.entities) {
            stepEntities(state.birds, state.world, state.routine, step);
            const entities = state.routine.entities;
            if (entities.carried && !useStages.getState().entityCarried) useStages.setState({ entityCarried: true });
            if (entities.phase === "done" && !useStages.getState().entityRescueComplete) useStages.setState({ entityRescueComplete: true });
         } else if (state.routine.supplies) {
            state.routine.time += step;
            const supplies = state.routine.supplies;
            stepSupplies(supplies, state.birds, state.profiles, step);
            const gate = supplies.gateId ? state.routine.gates.get(supplies.gateId) : undefined;
            if (gate) gate.progress = supplies.opening;
            if (supplies.sackStowed && !useStages.getState().supplySackStowed) {
               useStages.setState({ supplySackStowed: true });
            }
         } else {
            stepRoutines(state.birds, state.profiles, state.world, state.routine, step);
            if (state.routine.gatesLocked) for (const gate of state.routine.gates.values()) {
               gate.progress = 0; gate.requested = false; gate.manualOpen = false;
            }
         }
      }
      const supplies = state.routine.supplies;
      if (supplies) {
         const corn = Math.round(supplies.cornLevel * 100);
         const water = Math.round(supplies.waterLevel * 100);
         if (settings.supplyLevels?.corn !== corn || settings.supplyLevels?.water !== water) {
            useStages.setState({ supplyLevels: { corn, water } });
         }
      }
      accumulator.current += dt;
      if (accumulator.current >= .1) { advanceStage(accumulator.current); accumulator.current = 0; }
      if (state.routine.storm === "herd" && !settings.farmerEnteredCorral && farmerInsideCorral(state.routine, state.world)) {
         useStages.setState({ farmerEnteredCorral: true });
      }
   }, -1);
   return <SimulationContext.Provider value={enabled ? state : null}><group userData={{ requestGateToggle: enabled ? (id: string, stamp?: number) => toggleRoutineGate(state.routine, id, stamp) : undefined }}>{children}</group>
      {enabled && show && world?.colliders.map(box => <mesh key={box.id} name={`collider:${box.id}`} position={[box.x, box.y + box.height / 2, box.z]} rotation={[0, box.yaw, 0]} raycast={() => null} renderOrder={50}>
         <boxGeometry args={[box.halfX * 2, box.height, box.halfZ * 2]} />
         <meshBasicMaterial color="#ff2020" transparent opacity={.2} depthWrite={false} toneMapped={false} />
         <Edges color="#ff2020" toneMapped={false} />
      </mesh>)}
   </SimulationContext.Provider>;
}

/** Three's stochastic alpha mask dissolves each actor without modifying shared materials. */
function useActorDissolve(root: React.RefObject<Group | null>) {
   const originals = useRef(new Map<Mesh, Material | Material[]>());
   const masks = useRef(new Map<Material, Material>());
   useEffect(() => {
      const meshes = originals.current, materials = masks.current;
      return () => {
         for (const [mesh, material] of meshes) mesh.material = material;
         for (const mask of materials.values()) mask.dispose();
      };
   }, []);
   useFrame(() => {
      const coverage = actorCoverage();
      if (coverage === 1) {
         if (!originals.current.size) return;
         for (const [mesh, material] of originals.current) mesh.material = material;
         for (const mask of masks.current.values()) mask.dispose();
         originals.current.clear();
         masks.current.clear();
         return;
      }
      const masked = (source: Material) => {
         let material = masks.current.get(source);
         if (!material) {
            material = source.clone();
            material.transparent = false;
            material.alphaHash = true;
            masks.current.set(source, material);
         }
         return material;
      };
      root.current?.traverse(object => {
         if (!(object instanceof Mesh) || originals.current.has(object)) return;
         originals.current.set(object, object.material);
         object.material = Array.isArray(object.material) ? object.material.map(masked) : masked(object.material);
      });
      for (const [source, mask] of masks.current) mask.opacity = source.opacity * coverage;
   });
}

/** The existing farmer model plays authored clips while the scene routine owns travel. */
export function SimulatedFarmer({ object: o, tabletLightColor }: { object: SceneObject; tabletLightColor?: string }) {
   const simulation = useContext(SimulationContext);
   const playbackRate = useStages(state => simulation ? stagePlaybackRate(state.active.scenario) : 1);
   const root = useRef<Group>(null);
   useActorDissolve(root);
   const fallback = resolvedAnimation(o) as FarmerAnimation;
   const scale = sandboxScale({ ...o, animation: "idle" });
   const centerHeight = sandboxDimensions({ object: "farmer" }).height * o.size / 2;
   const [focus] = useState(() => new Vector3());
   const [pose, setPose] = useState(() => ({ animation: fallback, cycle: simulation?.actorCycle ?? -1 }));
   useFrame(() => {
      const farmer = simulation?.routine.supplies?.farmer ?? simulation?.routine.farmer;
      if (!root.current) return;
      const cycle = simulation?.actorCycle ?? -1;
      const animation = farmer?.id === o.id ? farmer.animation : fallback;
      // A teleport must not reveal the previous stage's pose while React commits the next one.
      root.current.visible = pose.cycle === cycle && (!simulation || simulation.cycle === useStages.getState().cycle);
      if (pose.cycle !== cycle || pose.animation !== animation) setPose({ animation, cycle });
      if (farmer?.id !== o.id) {
         root.current.position.set(...o.position); root.current.rotation.y = o.rotation * Math.PI / 180;
         return;
      }
      root.current.position.set(farmer.x, o.position[1], farmer.z);
      root.current.rotation.y = farmer.yaw;
      if (simulation?.routine.storm) {
         root.current.getWorldPosition(focus);
         focus.y += centerHeight;
         simulation.farmerFocus = focus;
      }
   }, -.5);
   const followsRoutine = (simulation?.routine.supplies?.farmer ?? simulation?.routine.farmer)?.id === o.id;
   return <group ref={root} userData={{ sceneObjectId: o.id }} position={o.position} rotation={[0, o.rotation * Math.PI / 180, 0]} scale={scale}>
      <Farmer id={o.id} scale={1} surface={o.surface} tabletLightColor={tabletLightColor} animation={followsRoutine ? pose.animation : fallback} poseCycle={pose.cycle}
         walkRate={(simulation?.routine.supplies ? SUPPLY_WALK_RATE : 1) * playbackRate}
         herdingWalkRate={simulation?.routine.storm ? playbackRate : undefined}
         interactionTime={() => {
            const supplies = simulation?.routine.supplies;
            return supplies?.farmer.id === o.id && supplies.farmer.animation === pose.animation ? supplies.elapsed : undefined;
         }}
         herdingSeconds={followsRoutine && simulation?.routine.farmer?.herdingSeconds !== undefined ? simulation.routine.farmer.herdingSeconds / playbackRate : undefined} />
   </group>;
}

/** Frame the search, reveal the hidden bird, then follow its rescuer. */
export function EntitiesCamera() {
   const simulation = useContext(SimulationContext);
   const { camera, controls } = useThree();
   const preparing = useScenePreparing();
   const loading = useLoadingSession();
   const shot = useMemo(() => ({ active: false, eye: new Vector3(), target: new Vector3(), zoom: 1, next: new Vector3(), offset: new Vector3() }), []);
   useFrame((_, dt) => {
      if (!(camera instanceof OrthographicCamera) || !controls || preparing || loading?.ready === false) return;
      const orbit = controls as OrbitControls, routine = simulation?.routine.entities, farmer = simulation?.routine.farmer;
      if (!routine || !farmer) {
         if (shot.active) { camera.position.copy(shot.eye); orbit.target.copy(shot.target); camera.zoom = shot.zoom; camera.updateProjectionMatrix(); orbit.update(); shot.active = false; }
         return;
      }
      if (!shot.active) { shot.active = true; shot.eye.copy(camera.position); shot.target.copy(orbit.target); shot.zoom = camera.zoom; }
      const scanning = routine.stage === "scan" && !entityScanHasResult();
      const result = routine.stage === "scan" && !scanning;
      const focus = routine.phase === "done" ? routine.inside : (result || routine.stage === "rescue" && !routine.carried) ? routine.hiding : farmer;
      shot.next.set(focus.x, 1, focus.z);
      if (scanning) shot.next.set((farmer.x + routine.hiding.x) / 2, 1, (farmer.z + routine.hiding.z) / 2);
      shot.offset.subVectors(shot.next, orbit.target).multiplyScalar(1 - Math.exp(-Math.min(dt, .1) * 5));
      orbit.target.add(shot.offset); camera.position.add(shot.offset);
      camera.zoom = MathUtils.lerp(camera.zoom, INITIAL_ZOOM * (scanning ? .88 : 1.14), 1 - Math.exp(-Math.min(dt, .1) * 5));
      camera.updateProjectionMatrix(); orbit.update();
   });
   return null;
}

/** Follow the farmer until the hail, then frame the corral and garden together. */
export function StormCamera() {
   const simulation = useContext(SimulationContext);
   const { camera, controls, size } = useThree();
   const preparing = useScenePreparing();
   const loading = useLoadingSession();
   const framing = useRef({
      active: false,
      shelterFramed: false,
      routine: undefined as SimulationState["routine"]["storm"],
      startEye: new Vector3(), startTarget: new Vector3(), offset: new Vector3(), target: new Vector3(), screenOffset: new Vector3(),
      startZoom: 1, zoom: 1,
   });
   useFrame((_, delta) => {
      if (!(camera instanceof OrthographicCamera) || !controls || preparing || loading?.ready === false) return;
      const orbit = controls as OrbitControls;
      const shot = framing.current;
      const routine = simulation?.routine;
      if (shot.routine !== routine?.storm) {
         shot.routine = routine?.storm;
         shot.shelterFramed = false;
         shot.zoom = camera.zoom;
      }
      const focus = routine?.storm === "scout" || routine?.storm === "herd" ? simulation?.farmerFocus : undefined;
      const shelter = routine?.storm === "shelter" ? routine.farmer?.home : undefined;
      if (!shelter) shot.shelterFramed = false;
      if (shot.shelterFramed || (!shot.active && !focus && !shelter)) return;
      if (!routine?.storm) {
         camera.position.copy(shot.startEye);
         orbit.target.copy(shot.startTarget);
         camera.zoom = shot.startZoom;
         camera.updateProjectionMatrix();
         orbit.update();
         shot.active = false;
         return;
      }
      if (!shot.active) {
         shot.active = true;
         shot.startEye.copy(camera.position);
         shot.startTarget.copy(orbit.target);
         shot.startZoom = camera.zoom;
         shot.zoom = camera.zoom;
      }
      const shelterZoom = INITIAL_ZOOM * .72;
      const nextZoom = focus && routine?.storm === "herd" ? INITIAL_ZOOM * 1.55 : shelter ? shelterZoom : shot.startZoom;
      const nextTarget = focus ?? shot.startTarget;
      shot.target.copy(nextTarget);
      if (shelter) {
         // Match the reference's upper-left farmer placement while leaving room for the garden.
         shot.screenOffset.set(.14 * size.width / shelterZoom, -.17 * size.height / shelterZoom, 0).applyQuaternion(camera.quaternion);
         shot.target.set(shelter.x, simulation?.farmerFocus?.y ?? .85, shelter.z).add(shot.screenOffset);
      }
      const currentZoom = focus ? shot.zoom : camera.zoom;
      shot.offset.subVectors(shot.target, orbit.target);
      const settled = shot.offset.lengthSq() < 1e-6 && Math.abs(currentZoom - nextZoom) < .001;
      const blend = settled ? 1 : 1 - Math.exp(-Math.min(delta, .1) * stagePlaybackRate("storm") * 5);
      // Track the rendered actor on this frame. Easing the target would make it lag behind the walk.
      if (!focus) shot.offset.multiplyScalar(blend);
      camera.position.add(shot.offset);
      orbit.target.add(shot.offset);
      const zoom = MathUtils.lerp(currentZoom, nextZoom, blend);
      camera.zoom = focus ? camera.zoom * zoom / shot.zoom : zoom;
      shot.zoom = zoom;
      camera.updateProjectionMatrix();
      camera.lookAt(orbit.target);
      if (shelter) shot.shelterFramed = settled;
   });
   return null;
}

/** Add only the scripted camera motion, leaving orbit, pan and zoom available. */
export function SuppliesCamera() {
   const simulation = useContext(SimulationContext);
   const { camera, controls } = useThree();
   const framing = useMemo(() => ({
      routine: undefined as SupplyRoutine | undefined,
      target: new Vector3(), next: new Vector3(), offset: new Vector3(),
      zoom: 1, beforeZoom: 1, beforeTarget: new Vector3(), beforeEye: new Vector3(),
      beforeSeatedOrbit: new Vector3(),
   }), []);
   useFrame((_, dt) => {
      const supplies = simulation?.routine.supplies;
      if (!(camera instanceof OrthographicCamera) || !controls) return;
      const orbit = controls as OrbitControls;
      const wasSeated = framing.routine?.stage === "empty";
      const seated = supplies?.stage === "empty";
      if (!supplies) {
         if (framing.routine) {
            framing.routine = undefined;
            camera.position.copy(framing.beforeEye);
            orbit.target.copy(framing.beforeTarget);
            camera.zoom = framing.beforeZoom;
            camera.updateProjectionMatrix();
            orbit.update();
         }
         return;
      }
      if (wasSeated && !seated) camera.position.copy(orbit.target).add(framing.beforeSeatedOrbit);
      if (!framing.routine) {
         framing.beforeEye.copy(camera.position);
         framing.beforeTarget.copy(orbit.target);
         framing.beforeZoom = camera.zoom;
         framing.target.copy(orbit.target);
         framing.zoom = camera.zoom;
      }
      const changed = framing.routine !== supplies;
      framing.routine = supplies;
      if (changed && seated) {
         if (!wasSeated) framing.beforeSeatedOrbit.subVectors(camera.position, orbit.target);
         camera.position.copy(orbit.target).addScaledVector(
            framing.offset.set(.8, 1, 1).normalize(), framing.beforeSeatedOrbit.length(),
         );
      }
      const focus = supplies.phase === "done" ? supplies.garden : supplies.farmer;
      framing.next.set(focus.x + (seated ? .12 : 0), seated ? .06 : 1.15, focus.z + (seated ? .04 : -1));
      const zoom = INITIAL_ZOOM * (seated ? 2.16 : supplies.stage === "refill" && supplies.phase !== "done" ? 1.4 : 1);
      if (!changed && framing.target.distanceToSquared(framing.next) < 1e-8 && Math.abs(framing.zoom - zoom) < 1e-5) return;
      // Each new stage owns its framing even if the user panned during the previous one.
      if (changed) framing.target.copy(orbit.target);
      const blend = changed ? 1 : 1 - Math.exp(-dt * stagePlaybackRate("supplies") * 4);
      framing.offset.subVectors(framing.next, framing.target).multiplyScalar(blend);
      framing.target.add(framing.offset);
      orbit.target.add(framing.offset);
      camera.position.add(framing.offset);
      const nextZoom = MathUtils.lerp(framing.zoom, zoom, blend);
      camera.zoom = changed ? nextZoom : camera.zoom * nextZoom / framing.zoom;
      framing.zoom = nextZoom;
      camera.updateProjectionMatrix();
      orbit.update();
   });
   return null;
}

/** Animation-only input: the route and root transform remain owned by the profile engine. */
export function SimulatedBird({ object: o }: { object: SceneObject }) {
   const simulation = useContext(SimulationContext);
   const root = useRef<Group>(null);
   useActorDissolve(root);
   const [animation, setAnimation] = useState<ChickenAnimation>("idle");
   const motion = useMemo(() => new BirdMotionClock(), []);
   useEffect(() => {
      motion.setHop(() => {
         const bird = simulation?.birds.find(b => b.id === o.id);
         if (bird && bird.clickTime === undefined && bird.animation !== "flap") bird.clickTime = 0;
      });
      return () => { motion.setHop(); };
   }, [motion, simulation, o.id]);
   useFrame(() => {
      const index = simulation?.birds.findIndex(b => b.id === o.id) ?? -1;
      const bird = simulation?.birds[index];
      if (!bird || !root.current) return;
      root.current.userData.infraredReveal = simulation?.routine.entities?.hiddenId === bird.id && !simulation.routine.entities.carried && (simulation.routine.entities.stage === "rescue" || simulation.routine.entities.stage === "scan" && entityScanHasResult());
      root.current.visible = !(simulation?.routine.entities?.hiddenId === bird.id && simulation.routine.entities.carried);
      root.current.position.set(bird.x, o.position[1] + bird.height, bird.z);
      root.current.rotation.y = bird.yaw - (o.object === "chicken" ? Math.PI / 2 : 0);
      motion.setPose(bird.clickTime !== undefined ? "flap" : bird.animation, bird.clickTime ?? bird.animationTime);
      if (animation !== motion.animation) setAnimation(motion.animation);
   }, -.5);
   const scale = sandboxScale({ ...o, animation: "idle" });
   return <group ref={root} userData={{ sceneObjectId: o.id }} position={o.position} rotation={[0, o.rotation * Math.PI / 180, 0]} scale={scale}>
      {o.object === "duck" ? <Duck motion={motion} animation={animation === "crow" ? "idle" : animation} surface={o.surface} />
         : o.variant === "rooster" ? <Rooster motion={motion} id={o.id} scale={1} animation={animation} />
            : <Chicken motion={motion} id={o.id} scale={1} animation={animation} variant={o.variant === "black" || o.variant === "brown" ? o.variant : "white"} />}
   </group>;
}

