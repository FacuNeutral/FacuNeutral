import { Suspense, useRef, useEffect } from "react";
import { Bounds, useBounds } from "@react-three/drei";
import { Box3, Plane, Vector3 } from "three";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { useEditorStore } from "@/zustand/editor/editor.store";
import type { SceneObject, Scenario } from "../data/scenarioSchema";
import { footprint, objectSlot, isStructure, snapPosition, canPlace } from "./config/editorPlacement";
import { sandboxScale, sandboxDimensions } from "./config/sandboxSizing";
import { mainGroundType } from "./config/mainScene";
import TimeOfDayLighting from "../environment/lighting/TimeOfDayLighting";
import Terrain from "./terrain/Terrain";
import { RockInstances } from "../objects/environmental/rock/Rock";
import { TreeInstances } from "../objects/environmental/tree/Tree";
import { FlowersInstances } from "../objects/environmental/flowers/Flowers";
import { CropPlantInstances } from "../objects/environmental/crops/CropPlants";
import { HouseInstances } from "../objects/primary/house/House";
import { NestingBoxInstances } from "../objects/primary/nesting-box/NestingBox";
import { EnclosureInstances } from "../objects/primary/enclosure/Enclosure";
import { SANDBOX_VARIANTS } from "./config/sandboxVariants";
import type { EnclosureVariant } from "../objects/primary/enclosure/enclosureModel";
import Chicken from "../objects/entities/chicken/Chicken";
import Rooster from "../objects/entities/chicken/Rooster";
import Farmer from "../objects/entities/farmer/Farmer";
import SupplySystem from "./assemblies/SupplySystem";
import TestCube from "../development/TestCube";
import { resolvedAnimation } from "../shared/editorAnimations";
import { vegetationAnimation } from "../shared/vegetationMotion";
import type { ChickenAnimation } from "../objects/entities/chicken/Chicken.types";
import type { FarmerAnimation } from "../objects/entities/farmer/Farmer.types";
import type { SupplyAnimation } from "../objects/primary/supply-system/SupplySystem.types";
import { tileHeight } from "./terrain/terrainHeight";
import { TILE_SIZE } from "./terrain/terrain.types";
import EditorGizmo, { type DragAxis } from "./EditorGizmo";

export function EditorModels({ objects }: { objects: SceneObject[] }) {
   const placements = (type: string, variant?: string, open?: boolean) => objects.filter((o) => o.object === type && (variant === undefined || o.variant === variant) && (open === undefined || !!o.open === open))
      .map((o) => ({ id: o.id, position: [o.position[0], o.position[1] + sandboxDimensions(objectSlot(o)).groundOffset * o.size, o.position[2]] as [number, number, number], rotationY: o.rotation * Math.PI / 180, scale: sandboxScale(objectSlot(o)), animation: vegetationAnimation(resolvedAnimation(o)), windIntensity: o.windIntensity }));
   return <>
      <RockInstances variant="plain" placements={placements("rock", "plain")} /><RockInstances variant="moss" placements={placements("rock", "moss")} />
      <TreeInstances variant="apple" placements={placements("tree", "apple")} /><TreeInstances variant="peach" placements={placements("tree", "peach")} />
      <FlowersInstances placements={placements("flowers")} />
      <CropPlantInstances variant="round-leaf" plants={placements("round-leaf")} /><CropPlantInstances variant="long-leaf" plants={placements("long-leaf")} />
      <HouseInstances variant="white-slate" placements={placements("house", "white-slate")} /><HouseInstances variant="brick-terracotta" placements={placements("house", "brick-terracotta")} />
      {(["soil", "straw", "eggs"] as const).map((v) => <NestingBoxInstances key={v} variant={v} placements={placements("nesting-box", v)} />)}
      {SANDBOX_VARIANTS.enclosure!.map(({ id }) => <group key={id}>
         <EnclosureInstances variant={id as EnclosureVariant} placements={placements("enclosure", id, false)} />
         <EnclosureInstances variant={id as EnclosureVariant} open placements={placements("enclosure", id, true)} />
      </group>)}
      {objects.filter((o) => ["chicken", "farmer", "cube", "supply-system"].includes(o.object)).map((o) => <group key={o.id} position={o.position} rotation={[0, o.rotation * Math.PI / 180, 0]} scale={sandboxScale(objectSlot(o))}>
         <Suspense fallback={null}>
            {o.object === "chicken" && (o.variant === "rooster" ? <Rooster id={o.id} scale={1} animation={resolvedAnimation(o) as ChickenAnimation} /> : <Chicken id={o.id} scale={1} variant={o.variant === "white" ? "white" : "brown"} animation={resolvedAnimation(o) as ChickenAnimation} />)}
            {o.object === "farmer" && <Farmer id={o.id} scale={1} animation={resolvedAnimation(o) as FarmerAnimation} secondary={o.secondary} />}
            {o.object === "cube" && <TestCube />}
            {o.object === "supply-system" && <SupplySystem id={o.id} variant={o.variant === "corn" ? "corn" : "water"} animation={resolvedAnimation(o) as SupplyAnimation} tankLevel={0.7} containerLevel={0.7} />}
         </Suspense>
      </group>)}
   </>;
}

function SceneCamera({ scene, objects }: { scene: Scenario; objects: SceneObject[] }) {
   const bounds = useBounds();
   const { camera, controls } = useThree();
   const focusId = useEditorStore((s) => s.focusId), revision = useEditorStore((s) => s.cameraRevision);
   useEffect(() => {
      const object = objects.find((o) => o.id === focusId);
      if (object) {
         const d = sandboxDimensions(objectSlot(object)), span = Math.max(d.width, d.height, d.depth) * object.size;
         const center = new Vector3(...object.position).add(new Vector3(0, d.height * object.size / 2, 0));
         const padding = new Vector3(span, span, span);
         bounds.refresh(new Box3(center.clone().sub(padding), center.clone().add(padding))).clip().fit();
      } else {
         camera.position.set(10, 10, 10);
         const orbit = controls as unknown as { target: Vector3; update: () => void } | null;
         orbit?.target.set(0, 0, 0); orbit?.update();
         const half = scene.tiles * TILE_SIZE / 2;
         bounds.refresh(new Box3(new Vector3(-half, -0.6, -half), new Vector3(half, 3, half))).clip().fit();
      }
      // Camera framing runs on explicit requests, not on each object edit.
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [focusId, revision, scene.id]);
   return null;
}

const groundPlane = new Plane(new Vector3(0, 1, 0), 0);
export default function EditorScene({ scene, interactive = false }: { scene: Scenario; interactive?: boolean }) {
   const drag = useRef<{ offset: [number, number]; origin: SceneObject["position"]; axis?: DragAxis } | null>(null);
   const state = useEditorStore();
   const heightAt = (ix: number, iz: number) => scene.terrainCells?.[`${ix},${iz}`]?.height ?? tileHeight(scene.relief ?? "flat", ix, iz, scene.seed ?? 1);
   const groundHeight = (o: SceneObject) => heightAt(Math.round(o.position[0] / TILE_SIZE), Math.round(o.position[2] / TILE_SIZE));
   const visible = scene.objects.filter((o) => !interactive || !state.isolated || isStructure(o) === (state.layer === "structures"));
   const objects = state.draft && interactive ? [...visible.filter((o) => o.id !== state.draft!.id), state.draft] : visible;
   const groundedObjects = objects.map((o) => ({ ...o, position: [o.position[0], o.position[1] + groundHeight(o), o.position[2]] as SceneObject["position"] }));
   const active = state.draft ?? objects.find((o) => o.id === state.selectedId);
   const valid = active ? canPlace(active, scene.objects, scene.tiles) : true;
   const point = (e: ThreeEvent<PointerEvent | MouseEvent>) => e.ray.intersectPlane(groundPlane, new Vector3());
   const beginDrag = (object: SceneObject, event: ThreeEvent<PointerEvent>, axis?: DragAxis) => {
      const p = point(event);
      if (!p) return;
      event.stopPropagation();
      drag.current = { offset: [object.position[0] - p.x, object.position[2] - p.z], origin: [...object.position], axis };
      state.set({ draft: structuredClone(object), dragging: true });
      (event.target as HTMLElement).setPointerCapture(event.pointerId);
   };
   const move = (e: ThreeEvent<PointerEvent>) => {
      const s = useEditorStore.getState();
      if (!s.draft) return;
      const p = point(e); if (!p) return;
      e.stopPropagation();
      const o = s.draft;
      const gesture = s.dragging ? drag.current : null;
      const x = gesture?.axis === "z" ? gesture.origin[0] : p.x + (gesture?.offset[0] ?? 0);
      const z = gesture?.axis === "x" ? gesture.origin[2] : p.z + (gesture?.offset[1] ?? 0);
      s.set({ draft: { ...o, position: snapPosition(o, x, z) } });
   };
   const finish = (e: ThreeEvent<PointerEvent>) => {
      const s = useEditorStore.getState(); if (!s.dragging) return;
      e.stopPropagation();
      if (s.draft) s.commit(s.draft);
      s.set({ dragging: false, draft: null });
      drag.current = null;
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
   };
   const paint = (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      const s = useEditorStore.getState(); if (!s.ready || s.busy) return;
      const ix = Math.round(e.point.x / TILE_SIZE), iz = Math.round(e.point.z / TILE_SIZE);
      const cells = { ...scene.terrainCells }, start = -Math.floor(scene.tiles / 2);
      for (let x = ix - s.brushRadius; x <= ix + s.brushRadius; x++) for (let z = iz - s.brushRadius; z <= iz + s.brushRadius; z++) {
         if (x < start || z < start || x >= start + scene.tiles || z >= start + scene.tiles) continue;
         const key = `${x},${z}`, cell = { ...cells[key] };
         if (s.terrainTool === "reset") { delete cells[key]; continue; }
         if (s.terrainTool === "paint") cell.type = s.terrainType;
         else cell.height = s.terrainTool === "flatten" ? 0 : Math.max(0, Math.min(20, heightAt(x, z) + (s.terrainTool === "raise" ? 0.5 : -0.5)));
         cells[key] = cell;
      }
      s.patchScenario({ terrainCells: cells });
   };
   return <>
      <TimeOfDayLighting hour={scene.hour} settings={scene.lighting} />
      <Bounds key={scene.id} fit={!interactive} clip={!interactive} margin={1.15}>
         <group onClick={interactive && state.mode === "terrain" ? paint : undefined}><Terrain tiles={scene.tiles} relief={scene.relief} seed={scene.seed} heightAt={heightAt}
            tileType={(ix, iz) => scene.terrainCells?.[`${ix},${iz}`]?.type ?? (scene.ground === "context" ? mainGroundType(ix, iz) : scene.ground)} gap={scene.gap ?? 0.035} stones={scene.stones ?? 0} /></group>
         <EditorModels objects={groundedObjects} />
         {interactive && <SceneCamera scene={scene} objects={groundedObjects} />}
      </Bounds>
      {interactive && state.mode === "placement" && <>
         <mesh rotation={[-Math.PI / 2, 0, 0]} position={[scene.tiles % 2 === 0 ? -TILE_SIZE / 2 : 0, 0.015, scene.tiles % 2 === 0 ? -TILE_SIZE / 2 : 0]} onPointerMove={move} onPointerUp={finish}
            onClick={(e) => { e.stopPropagation(); const s = useEditorStore.getState(); if (s.draft && !s.dragging) s.commit(s.draft); else if (!s.dragging) s.clearSelection(); }}>
            <planeGeometry args={[scene.tiles * 1.5, scene.tiles * 1.5]} /><meshBasicMaterial visible={false} />
         </mesh>
         {state.mode === "placement" && visible.map((o) => {
            const b = footprint(o), d = sandboxDimensions(objectSlot(o));
            const editable = isStructure(o) === (state.layer === "structures");
            return <mesh key={o.id} position={[o.position[0] + (b.minX + b.maxX) / 2, o.position[1] + groundHeight(o) + d.height * o.size / 2, o.position[2] + (b.minZ + b.maxZ) / 2]}
               onPointerMove={move} onPointerUp={finish} onClick={(e) => {
                  e.stopPropagation(); const s = useEditorStore.getState();
                  if (e.ctrlKey && e.shiftKey && s.focusEnabled) s.set({ focusId: o.id, cameraRevision: s.cameraRevision + 1 });
                  else if (s.draft && !s.dragging) s.commit(s.draft);
               }}
               onPointerDown={(e) => {
                  if (e.button !== 0 || !state.ready || state.busy) return;
                  if (state.mode !== "placement") return;
                  if (e.ctrlKey) { e.stopPropagation(); state.select(o.id); return; }
                  if (!editable || state.selectedId !== o.id || state.draft) return;
                  beginDrag(o, e);
               }}>
               <boxGeometry args={[Math.max(0.2, b.maxX - b.minX), Math.max(0.2, d.height * o.size), Math.max(0.2, b.maxZ - b.minZ)]} /><meshBasicMaterial visible={false} />
            </mesh>;
         })}
         {active && (() => { const b = footprint(active); return <mesh position={[active.position[0] + (b.minX + b.maxX) / 2, groundHeight(active) + 0.035, active.position[2] + (b.minZ + b.maxZ) / 2]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
            <planeGeometry args={[b.maxX - b.minX, b.maxZ - b.minZ]} /><meshBasicMaterial color={valid ? "#51e995" : "#ff5555"} transparent opacity={0.45} depthWrite={false} />
         </mesh>; })()}
         {state.mode === "placement" && active && (!state.draft || state.dragging) && <EditorGizmo object={{ ...active, position: [active.position[0], active.position[1] + groundHeight(active), active.position[2]] }} onDragStart={(event, axis) => beginDrag(active, event, axis)} onDragMove={move} onDragEnd={finish} />}
      </>}
   </>;
}

