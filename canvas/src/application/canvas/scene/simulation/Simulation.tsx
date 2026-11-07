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
import { sandboxScale } from "../config/sandboxSizing";
import { useLoadingSession, useScenePreparing } from "../../core/loadingContext";
import { INITIAL_ZOOM } from "../../core/CanvasViewport";
import { actorCoverage, advanceStage, useStages } from "../../state/stagesStore";
import { buildCollisionWorld } from "./buildCollisionWorld";
import { containsPoint, projectPoint } from "./collisions";
import { createBird } from "./flock";
import { entitySettings, isBird } from "./stageRuntime";
import { createRoutineState, initializeFarmerRoutine, initializeRoutines, stepRoutines, toggleRoutineGate, updateRoutineProfiles } from "./routines";

import { SimulationContext, type SimulationState } from "./simulationContext";
import { initializeSupplies, stepSupplies, type SupplyRoutine } from "./supplyRoutine";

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
   const [state] = useState<SimulationState>(() => ({ birds: [], profiles: new Map(), routine: createRoutineState(), cycle: -1 }));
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
            const p = projectPoint({ x: resolved.position[0], z: resolved.position[2] }, radius, world, { rest: profile.mode === "sleep", gates: true });
            bird.x = p.x; bird.z = p.z; bird.routine = undefined;
         }
         bird.commandPosition = command;
         state.profiles.set(o.id, profile);
         return [bird];
      });
      if (state.cycle !== cycle) {
         state.routine = createRoutineState();
         initializeRoutines(state.birds, state.profiles, world, state.routine, stage?.birdRoutine);
         if (stage?.supplyRoutine) state.routine.supplies = initializeSupplies(stage.supplyRoutine, objects, state.birds, world);
         if (stage) initializeFarmerRoutine(objects.find(o => o.object === "farmer"), stage, world, state.routine);
         state.cycle = cycle;
      }
      updateRoutineProfiles(state.birds, state.profiles, world, state.routine);
   // Authored transforms are keyed above; the stable runtime survives timeline and profile changes.
   // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [state, world, enabled, profilesDb, cycle, eventBoundary]);
   const accumulator = useRef(0);
   useFrame((_, delta) => {
      const settings = useStages.getState();
      if (!enabled || preparing || loading?.ready === false || !settings.playing || document.hidden || !state.world) return;
      const stage = settings.database.scenarios[settings.active.scenario].find(s => s.id === settings.active.stage);
      if (!stage?.scene) return;
      const dt = Math.min(delta, .1);
      for (let remaining = dt; remaining > 0; remaining -= .025) {
         const step = Math.min(.025, remaining);
         if (state.routine.supplies) {
            state.routine.time += step;
            const supplies = state.routine.supplies;
            stepSupplies(supplies, state.birds, state.profiles, step);
            const gate = supplies.gateId ? state.routine.gates.get(supplies.gateId) : undefined;
            if (gate) gate.progress = supplies.opening;
            if (supplies.sackStowed && !useStages.getState().supplySackStowed) {
               useStages.setState({ supplySackStowed: true });
            }
         } else stepRoutines(state.birds, state.profiles, state.world, state.routine, step);
      }
      accumulator.current += dt;
      if (accumulator.current >= .1) { advanceStage(accumulator.current); accumulator.current = 0; }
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
export function SimulatedFarmer({ object: o }: { object: SceneObject }) {
   const simulation = useContext(SimulationContext);
   const root = useRef<Group>(null);
   useActorDissolve(root);
   const fallback = resolvedAnimation(o) as FarmerAnimation;
   const [animation, setAnimation] = useState<FarmerAnimation>(fallback);
   useFrame(() => {
      const farmer = simulation?.routine.supplies?.farmer ?? simulation?.routine.farmer;
      if (!root.current) return;
      if (farmer?.id !== o.id) {
         root.current.position.set(...o.position); root.current.rotation.y = o.rotation * Math.PI / 180;
         if (animation !== fallback) setAnimation(fallback);
         return;
      }
      root.current.position.set(farmer.x, o.position[1], farmer.z);
      root.current.rotation.y = farmer.yaw;
      if (animation !== farmer.animation) setAnimation(farmer.animation);
   }, -.5);
   const followsRoutine = (simulation?.routine.supplies?.farmer ?? simulation?.routine.farmer)?.id === o.id;
   return <group ref={root} userData={{ sceneObjectId: o.id }} position={o.position} rotation={[0, o.rotation * Math.PI / 180, 0]} scale={sandboxScale({ ...o, animation: "idle" })}>
      <Farmer id={o.id} scale={1} surface={o.surface} animation={followsRoutine ? animation : fallback}
         walkRate={simulation?.routine.supplies ? SUPPLY_WALK_RATE : 1}
         interactionTime={() => {
            const supplies = simulation?.routine.supplies;
            return supplies?.farmer.id === o.id && supplies.farmer.animation === animation ? supplies.elapsed : undefined;
         }}
         herdingSeconds={followsRoutine ? simulation?.routine.farmer?.herdingSeconds : undefined} />
   </group>;
}

/** Add only the scripted camera motion, leaving orbit, pan and zoom available. */
export function SuppliesCamera() {
   const simulation = useContext(SimulationContext);
   const { camera, controls } = useThree();
   const framing = useMemo(() => ({
      routine: undefined as SupplyRoutine | undefined,
      target: new Vector3(), next: new Vector3(), offset: new Vector3(),
      zoom: 1, beforeZoom: 1, beforeTarget: new Vector3(),
      beforeSeatedOrbit: new Vector3(),
   }), []);
   useFrame((_, dt) => {
      const supplies = simulation?.routine.supplies;
      if (!(camera instanceof OrthographicCamera) || !controls) return;
      const orbit = controls as OrbitControls;
      const wasSeated = framing.routine?.stage === "empty";
      const seated = supplies?.stage === "empty";
      if (wasSeated && !seated) camera.position.copy(orbit.target).add(framing.beforeSeatedOrbit);
      if (!supplies) {
         if (framing.routine) {
            framing.routine = undefined;
            camera.position.add(framing.offset.subVectors(framing.beforeTarget, orbit.target));
            orbit.target.copy(framing.beforeTarget);
            camera.zoom = framing.beforeZoom;
            camera.updateProjectionMatrix();
            orbit.update();
         }
         return;
      }
      if (!framing.routine) {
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
      if (framing.target.distanceToSquared(framing.next) < 1e-8 && Math.abs(framing.zoom - zoom) < 1e-5) return;
      const blend = changed ? 1 : 1 - Math.exp(-dt * 4);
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

