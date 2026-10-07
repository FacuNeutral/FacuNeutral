import { Suspense, useRef, useEffect, useState, useCallback, useMemo } from "react";
import { Bounds, Edges, useBounds } from "@react-three/drei";
import { Box3, BufferGeometry, EdgesGeometry, Float32BufferAttribute, Group, InstancedMesh, LineBasicMaterial, LineSegments, Matrix4, Mesh, Plane, Vector3 } from "three";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEditorStore } from "@/zustand/editor/editor.store";
import type { SceneObject, Scenario } from "../data/scenarioSchema";
import { footprint, objectSlot, isStructure, snapPosition, canPlace } from "./config/editorPlacement";
import { sandboxScale, sandboxDimensions } from "./config/sandboxSizing";
import { mainGroundType } from "./config/mainScene";
import TimeOfDayLighting from "../environment/lighting/TimeOfDayLighting";
import SceneEffects from "../environment/effects/SceneEffects";
import WindParticles from "../environment/particles/WindParticles";
import { resolveAtmosphere } from "../environment/atmosphere";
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
import ModularTerrain from "./terrain/ModularTerrain";
import TerrainStoneBorder from "./terrain/TerrainStoneBorder";
import { objectTerrainSupport, scenarioSurface } from "./terrain/terrainSurface";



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
      {objects.filter((o) => ["chicken", "farmer", "cube", "supply-system"].includes(o.object)).map((o) => <group key={o.id} userData={{ sceneObjectId: o.id }} position={o.position} rotation={[0, o.rotation * Math.PI / 180, 0]} scale={sandboxScale(objectSlot(o))}>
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
         const distance = scene.tiles * TILE_SIZE;
         camera.position.set(distance, distance, distance);
         const orbit = controls as unknown as { target: Vector3; update: () => void } | null;
         orbit?.target.set(0, 0, 0); orbit?.update();
         const half = scene.tiles * TILE_SIZE / 2;
         bounds.refresh(new Box3(new Vector3(-half, -0.6, -half), new Vector3(half, 3, half))).clip().fit();
      }
      // Camera framing runs on explicit requests, not on each object edit.
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [revision, scene.id]);
   return null;
}

const groundPlane = new Plane(new Vector3(0, 1, 0), 0);

function TerrainHighlight({ scene, x, z, selected = false }: { scene: Scenario; x: number; z: number; selected?: boolean }) {
   const geometry = useMemo(() => {
      const positions: number[] = [], indices: number[] = [];
      for (let v = 0; v <= 4; v++) for (let u = 0; u <= 4; u++) {
         const px = (x - 0.5 + u / 4) * TILE_SIZE, pz = (z - 0.5 + v / 4) * TILE_SIZE;
         const surface = scenarioSurface(scene, px + (u === 4 ? -0.00001 : 0.00001), pz + (v === 4 ? -0.00001 : 0.00001));
         positions.push(px, Math.max(surface.height, surface.waterLevel ?? surface.height) + 0.04, pz);
         if (u < 4 && v < 4) { const i = v * 5 + u; indices.push(i, i + 5, i + 1, i + 1, i + 5, i + 6); }
      }
      const result = new BufferGeometry();
      result.setAttribute("position", new Float32BufferAttribute(positions, 3)); result.setIndex(indices);
      return result;
   }, [scene, x, z]);
   useEffect(() => () => geometry.dispose(), [geometry]);
   return <mesh name={selected ? "selected-terrain-cell" : "terrain-brush-preview"} geometry={geometry} raycast={() => null}>
      <meshBasicMaterial color="#a855f7" transparent opacity={selected ? 0.38 : 0.16} depthWrite={false} toneMapped={false} />
      <Edges color="#c084fc" toneMapped={false} />
   </mesh>;
}

/** Draw plain purple mesh edges without postprocessing or lighting effects. */
function SelectedModelOutline({ id }: { id: string }) {
   const { scene } = useThree();
   const [overlay] = useState(() => new Group());
   const resources = useRef<{ traces: Map<Mesh, LineSegments>; material: LineBasicMaterial; matrix: Matrix4 } | null>(null);
   useEffect(() => {
      const current = { traces: new Map<Mesh, LineSegments>(), material: new LineBasicMaterial({ color: "#c084fc", depthWrite: false, toneMapped: false }), matrix: new Matrix4() };
      resources.current = current;
      return () => {
         resources.current = null;
         current.traces.forEach((line) => line.geometry.dispose());
         overlay.clear();
         current.material.dispose();
      };
   }, [overlay]);
   useFrame(() => {
      const current = resources.current;
      if (!current) return;
      scene.updateMatrixWorld();
      const present = new Set<Mesh>();
      scene.traverse((node) => {
         if (!(node instanceof Mesh) || !node.visible) return;
         const instance = node instanceof InstancedMesh ? (node.userData.placementIds as string[] | undefined)?.indexOf(id) ?? -1 : -1;
         let selected = false;
         for (let parent = node; parent; parent = parent.parent as Mesh) {
            if (parent.userData.sceneObjectId === id) { selected = true; break; }
         }
         if (!selected && instance < 0) return;
         present.add(node);
         let line = current.traces.get(node);
         if (!line) {
            line = new LineSegments(new EdgesGeometry(node.geometry, 25), current.material);
            line.matrixAutoUpdate = false;
            line.raycast = () => {};
            line.renderOrder = 5;
            current.traces.set(node, line);
            overlay.add(line);
         }
         line.matrix.copy(node.matrixWorld);
         if (node instanceof InstancedMesh && instance >= 0) {
            node.getMatrixAt(instance, current.matrix);
            line.matrix.multiply(current.matrix);
         }
         line.matrixWorldNeedsUpdate = true;
      });
      current.traces.forEach((line, mesh) => {
         if (present.has(mesh)) return;
         overlay.remove(line);
         line.geometry.dispose();
         current.traces.delete(mesh);
      });
   });
   return <primitive object={overlay} dispose={null} />;
}

export default function EditorScene({ scene, interactive = false }: { scene: Scenario; interactive?: boolean }) {
   const drag = useRef<{ offset: [number, number, number]; origin: SceneObject["position"]; plane: Plane; axis?: DragAxis } | null>(null);
   const { camera } = useThree();
   const [hover, setHover] = useState<[number, number] | null>(null);
   const state = useEditorStore();
   const cellAt = useCallback((ix: number, iz: number) => scene.terrainCells?.[`${ix},${iz}`], [scene.terrainCells]);
   const heightAt = useCallback((ix: number, iz: number) => cellAt(ix, iz)?.height ?? tileHeight(scene.relief ?? "flat", ix, iz, scene.seed ?? 1), [cellAt, scene.relief, scene.seed]);
   const tileType = useCallback((ix: number, iz: number) => cellAt(ix, iz)?.type ?? (scene.ground === "context" ? mainGroundType(ix, iz) : scene.ground), [cellAt, scene.ground]);
   const isRiverCell = useCallback((x: number, z: number) => cellAt(x, z)?.waterLevel !== undefined || !!cellAt(x, z)?.surface || !!cellAt(x, z)?.vegetation, [cellAt]);
   const isLandCell = useCallback((x: number, z: number) => !isRiverCell(x, z), [isRiverCell]);
   const hasRiverCells = useMemo(() => Object.values(scene.terrainCells ?? {}).some(cell => cell.waterLevel !== undefined || !!cell.surface || !!cell.vegetation), [scene.terrainCells]);
   const groundHeight = (o: SceneObject) => objectTerrainSupport(scene, o).height;
   const atmosphere = resolveAtmosphere(scene.atmosphere);
   const visible = scene.objects.filter((o) => !interactive || !state.isolated || isStructure(o) === (state.layer === "structures"));
   const objects = state.draft && interactive ? [...visible.filter((o) => o.id !== state.draft!.id), state.draft] : visible;
   const groundedObjects = objects.map((o) => ({ ...o, position: [o.position[0], o.position[1] + groundHeight(o), o.position[2]] as SceneObject["position"] }));
   const active = state.draft ?? objects.find((o) => o.id === state.selectedId);
   const valid = active ? canPlace(active, scene.objects, scene.tiles) && objectTerrainSupport(scene, active).supportsObjects : true;
   const point = (e: ThreeEvent<PointerEvent | MouseEvent>, plane = groundPlane) => e.ray.intersectPlane(plane, new Vector3());
   const beginDrag = (object: SceneObject, event: ThreeEvent<PointerEvent>, axis?: DragAxis) => {
      if (state.navigationTool !== "edit" || state.objectTool !== "move") return;
      const normal = camera.getWorldDirection(new Vector3()); normal.y = 0;
      if (normal.lengthSq() < 0.0001) normal.set(0, 0, 1);
      const plane = axis === "y" ? new Plane().setFromNormalAndCoplanarPoint(normal.normalize(), new Vector3(object.position[0], object.position[1] + groundHeight(object), object.position[2])) : groundPlane;
      const p = point(event, plane);
      if (!p) return;
      event.stopPropagation();
      drag.current = { offset: [object.position[0] - p.x, object.position[1] - p.y, object.position[2] - p.z], origin: [...object.position], plane, axis };
      state.set({ draft: structuredClone(object), dragging: true });
      (event.target as HTMLElement).setPointerCapture(event.pointerId);
   };
   const move = (e: ThreeEvent<PointerEvent>) => {
      const s = useEditorStore.getState();
      if (!s.draft || s.navigationTool !== "edit") return;
      const p = point(e, s.dragging ? drag.current?.plane : groundPlane); if (!p) return;
      e.stopPropagation();
      const o = s.draft;
      const gesture = s.dragging ? drag.current : null;
      const x = gesture?.axis === "z" || gesture?.axis === "y" ? gesture.origin[0] : p.x + (gesture?.offset[0] ?? 0);
      const z = gesture?.axis === "x" || gesture?.axis === "y" ? gesture.origin[2] : p.z + (gesture?.offset[2] ?? 0);
      const position = snapPosition(o, x, z);
      if (gesture?.axis === "y") position[1] = Math.max(-10, Math.min(30, Math.round((p.y + gesture.offset[1]) * 2) / 2));
      s.set({ draft: { ...o, position } });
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
      const s = useEditorStore.getState(); if (!s.ready || s.busy || s.navigationTool !== "edit" || e.button !== 0 || e.delta > 4) return;
      const ix = Math.round(e.point.x / TILE_SIZE), iz = Math.round(e.point.z / TILE_SIZE);
      const keys: string[] = [], start = -Math.floor(scene.tiles / 2);
      for (let x = ix - s.brushRadius; x <= ix + s.brushRadius; x++) for (let z = iz - s.brushRadius; z <= iz + s.brushRadius; z++) {
         if (x >= start && z >= start && x < start + scene.tiles && z < start + scene.tiles) keys.push(`${x},${z}`);
      }
      if (s.terrainTool === "select") {
         const selected = new Set(e.shiftKey || e.ctrlKey || e.metaKey ? s.selectedTerrain : []);
         for (const key of keys) { if (selected.has(key)) selected.delete(key); else selected.add(key); }
         s.set({ selectedTerrain: [...selected] });
      } else s.applyTerrain(s.terrainTool === "lake" ? [`${ix},${iz}`] : keys);
   };
   return <>
      <TimeOfDayLighting hour={scene.hour} settings={scene.lighting} />
      {atmosphere.particles.enabled && atmosphere.particles.amount > 0 && <WindParticles tiles={scene.tiles} hour={scene.hour} amount={atmosphere.particles.amount} wind={atmosphere.particles.wind} seed={scene.seed} lighting={scene.lighting} />}
      {atmosphere.effects.enabled && <SceneEffects intensity={atmosphere.effects.intensity} hour={scene.hour} wind={atmosphere.particles.wind} seed={scene.seed} sunColor={scene.lighting?.color} />}
      <Bounds key={scene.id} fit={!interactive} clip={!interactive} margin={1.15}>
         <group onClick={interactive && state.mode === "terrain" ? paint : undefined} onPointerLeave={() => setHover(null)} onPointerMove={interactive && state.mode === "terrain" && state.navigationTool === "edit" ? (event) => {
            const ix = Math.round(event.point.x / TILE_SIZE), iz = Math.round(event.point.z / TILE_SIZE);
            setHover((previous) => previous?.[0] === ix && previous?.[1] === iz ? previous : [ix, iz]);
         } : undefined}>{scene.terrainStyle === "illustrated"
            ? <ModularTerrain tiles={scene.tiles} cellAt={cellAt} heightAt={heightAt} tileType={tileType} stones={scene.stones ?? 0} gap={scene.gap ?? 0.035} />
            : <>
               <Terrain tiles={scene.tiles} cellAt={cellAt} includeCell={isLandCell} relief={scene.relief} seed={scene.seed} heightAt={heightAt} tileType={tileType} gap={scene.gap ?? 0.035} stones={scene.stones ?? 0} />
               {hasRiverCells && <ModularTerrain tiles={scene.tiles} cellAt={cellAt} includeCell={isRiverCell} heightAt={heightAt} tileType={tileType} stones={scene.stones ?? 0} gap={scene.gap ?? 0.035} />}
            </>}</group>
         {scene.stoneBorder && <TerrainStoneBorder scene={scene} />}
         <EditorModels objects={groundedObjects} />
         {interactive && <SceneCamera scene={scene} objects={groundedObjects} />}
      </Bounds>
      {interactive && state.mode === "terrain" && state.selectedTerrain.map(key => {
         const [x, z] = key.split(",").map(Number);
         return <TerrainHighlight key={key} scene={scene} x={x} z={z} selected />;
      })}
      {interactive && state.mode === "terrain" && state.navigationTool === "edit" && hover && Array.from({ length: ((state.terrainTool === "lake" ? state.lakeRadius : state.brushRadius) * 2 + 1) ** 2 }, (_, index) => {
         const radius = state.terrainTool === "lake" ? state.lakeRadius : state.brushRadius;
         const width = radius * 2 + 1, x = hover[0] + index % width - radius, z = hover[1] + Math.floor(index / width) - radius;
         const start = -Math.floor(scene.tiles / 2); if (x < start || z < start || x >= start + scene.tiles || z >= start + scene.tiles) return null;
         if (state.selectedTerrain.includes(`${x},${z}`)) return null;
         return <TerrainHighlight key={`${x},${z}`} scene={scene} x={x} z={z} />;
      })}
      {interactive && state.mode === "placement" && state.navigationTool === "edit" && <>
         <mesh rotation={[-Math.PI / 2, 0, 0]} position={[scene.tiles % 2 === 0 ? -TILE_SIZE / 2 : 0, 0.015, scene.tiles % 2 === 0 ? -TILE_SIZE / 2 : 0]} onPointerMove={move} onPointerUp={finish}
            onClick={(e) => { if (e.button !== 0 || e.delta > 4) return; e.stopPropagation(); const s = useEditorStore.getState(); if (s.draft && !s.dragging) s.commit(s.draft); else if (!s.dragging) s.clearSelection(); }}>
            <planeGeometry args={[scene.tiles * 1.5, scene.tiles * 1.5]} /><meshBasicMaterial visible={false} />
         </mesh>
         {state.mode === "placement" && visible.map((o) => {
            const b = footprint(o), d = sandboxDimensions(objectSlot(o));
            const editable = isStructure(o) === (state.layer === "structures");
            return <mesh key={o.id} position={[o.position[0] + (b.minX + b.maxX) / 2, o.position[1] + groundHeight(o) + d.height * o.size / 2, o.position[2] + (b.minZ + b.maxZ) / 2]}
               onPointerMove={move} onPointerUp={finish} onClick={(e) => {
                  if (e.button !== 0 || e.delta > 4 || !editable) return;
                  e.stopPropagation(); const s = useEditorStore.getState();
                  if (s.draft && !s.dragging) s.commit(s.draft);
                  else if (!s.dragging) s.select(o.id);
               }}
               onPointerDown={(e) => {
                  if (e.button !== 0 || !state.ready || state.busy || !editable) return;
                  if (state.mode !== "placement") return;
                  if (e.ctrlKey) { e.stopPropagation(); state.select(o.id); return; }
                  if (!editable || state.selectedId !== o.id || state.draft) return;
                  beginDrag(o, e);
               }}>
               <boxGeometry args={[Math.max(0.2, b.maxX - b.minX), Math.max(0.2, d.height * o.size), Math.max(0.2, b.maxZ - b.minZ)]} /><meshBasicMaterial visible={false} />
            </mesh>;
         })}
         {active && (() => { const b = footprint(active); return <mesh position={[active.position[0] + (b.minX + b.maxX) / 2, groundHeight(active) + 0.035, active.position[2] + (b.minZ + b.maxZ) / 2]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
            <planeGeometry args={[b.maxX - b.minX, b.maxZ - b.minZ]} /><meshBasicMaterial color={valid ? "#a855f7" : "#ff5555"} transparent opacity={0.48} depthWrite={false} toneMapped={false} /><Edges color={valid ? "#c084fc" : "#ff5555"} lineWidth={2} toneMapped={false} />
         </mesh>; })()}
         {active && <SelectedModelOutline key={active.id} id={active.id} />}
         {state.mode === "placement" && active && (!state.draft || state.dragging) && <EditorGizmo object={{ ...active, position: [active.position[0], active.position[1] + groundHeight(active), active.position[2]] }} onDragStart={(event, axis) => beginDrag(active, event, axis)} onDragMove={move} onDragEnd={finish} />}
      </>}
   </>;
}

