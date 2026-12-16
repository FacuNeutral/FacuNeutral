import { useCanvasDebug, debugEffectEnabled, debugObjectEnabled, debugGroup, debugScenario, debugAtmosphere } from "../development/debug/debugOptions";
import ObjectAppearance from "../shared/ObjectAppearance";
import ProgressiveScene, { ScenePreparationBoundary, type LoadingPart } from "../core/ProgressiveScene";
import FarmCameraFeed from "../core/FarmCameraFeed";
import { DEFAULT_LOADING, LOADING_STAGES, loadingObjectBatches } from "../core/loadingPolicy";
import { objectLoadingPreview, terrainLoadingPreview } from "../core/loadingPreview";
import { SceneAssetBoundary, useLoadingSession } from "../core/loadingContext";
import { useGeometryScene, useSceneOptimization, useOptimizationResidency, partitionOptimizedObjects } from "./useSceneOptimization";
import { OptimizationOutlines } from "./SceneOptimization";
import { Fragment, memo, useRef, useEffect, useLayoutEffect, useState, useCallback, useMemo } from "react";
import type { OrbitControls } from "three-stdlib";
import { Bounds, Edges, useBounds, useGLTF } from "@react-three/drei";
import { farmerModelUrl, henModelUrl, roosterModelUrl, duckModelUrl } from "../assets/manifest";
import { prepareStoryModel } from "../core/prepareEffects";
import { Box3, BufferGeometry, Color, EdgesGeometry, Float32BufferAttribute, Group, InstancedMesh, LineBasicMaterial, LineSegments, Matrix4, Mesh, Plane, Uniform, Vector3, Vector4, type WebGLRenderer } from "three";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEditorStore } from "@/iagro/use-cases/zustand/editor/editor.store";
import type { SceneObject, Scenario } from "../data/scenarioSchema";
import { footprint, objectSlot, editorLayer, snapPosition, canPlace } from "./config/editorPlacement";
import { mountSensorOnNearbyWall } from "./config/sensorPlacement";
import { mountLanternOnNearbyPost } from "./config/lanternPlacement";
import { sandboxScale, sandboxDimensions } from "./config/sandboxSizing";
import TimeOfDayLighting, { UnlitLighting } from "../environment/lighting/TimeOfDayLighting";
import CelestialBodies from "../environment/lighting/CelestialBodies";
import { useTransitionHour } from "@/iagro/use-cases/components/useTransitionHour";
import SceneEffects from "../environment/effects/SceneEffects";
import { InfraredResultContext, InfraredVisionContext, resolveInfrared } from "../environment/effects/infraredVision";
import GroundDust from "../environment/effects/GroundDust";
import WindParticles from "../environment/particles/WindParticles";
import { WindModeContext, windModeSettings } from "../environment/weather/windMode";
import { tintForWeather, weatherSettings } from "../environment/weather/weatherMode";
import { useWeatherTransition } from "../environment/weather/useWeatherTransition";
import { resolveLighting, resolveTimeOfDay } from "../environment/lighting/timeOfDay";
import Rain from "../environment/particles/Rain";
import Hail from "../environment/particles/Hail";
import Mist from "../environment/particles/Mist";
import Puddles from "../environment/weather/Puddles";
import { canPlacePuddle, MAX_PUDDLES, PUDDLE_RADIUS, randomPuddleRadius, resolvePuddles, withSatellites } from "./terrain/puddles";
import RainFog from "../environment/weather/RainFog";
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
import { CORRAL_WALL_HEIGHT } from "../objects/primary/enclosure/enclosureModel";
import Duck from "../objects/entities/duck/Duck";
import type { DuckAnimation } from "../objects/entities/duck/Duck.types";
import Chicken from "../objects/entities/chicken/Chicken";
import Rooster from "../objects/entities/chicken/Rooster";
import Farmer from "../objects/entities/farmer/Farmer";
import CropCover from "../objects/primary/crop-cover/CropCover";
import type { CropCoverAnimation } from "../objects/primary/crop-cover/CropCover.types";
import SupplySystem from "./assemblies/SupplySystem";
import TestCube from "../development/TestCube";
import { resolvedAnimation } from "../shared/editorAnimations";
import { vegetationAnimation } from "../shared/vegetationMotion";
import type { ChickenAnimation } from "../objects/entities/chicken/Chicken.types";
import type { FarmerAnimation } from "../objects/entities/farmer/Farmer.types";
import type { SupplyAnimation } from "../objects/primary/supply-system/SupplySystem.types";
import { sceneTerrainInputs } from "./terrain/sceneTerrainInputs";
import { terrainPackageKey } from "./terrain/terrainPackage";
import { TILE_SIZE } from "./terrain/terrain.types";
import EditorGizmo, { type DragAxis } from "./EditorGizmo";
import ModularTerrain from "./terrain/ModularTerrain";
import BaseBg from "./terrain/BaseBg";
import TerrainStoneBorder from "./terrain/TerrainStoneBorder";
import PathLantern from "../objects/primary/path-lantern/PathLantern";
import PathLanternLights from "../environment/lighting/PathLanternLights";
import { lanternPostOptions, PATH_LANTERN_ANCHORS, pathLanternPlacements, objectLanternPlacements } from "./config/pathLanterns";
import { objectTerrainSupport, scenarioSurface } from "./terrain/terrainSurface";
import { sceneBounds } from "./terrain/sceneBounds";
import PenLitter from "../objects/environmental/pen-litter/PenLitter";
import { DEFAULT_PEN_LITTER, resolveLitterZones } from "./terrain/penLitter";
import SensorInstances from "../objects/primary/sensor/Sensor";
import { EnvironmentalPropInstances } from "../objects/environmental/props/EnvironmentalProp";
import { ENVIRONMENTAL_PROP_TYPES, type EnvironmentalPropType } from "../data/scenarioSchema";
import CorralShelter from "./assemblies/CorralShelter";
import { type CorralSection, corralGroundScene, corralLayouts, corralWiringLayout } from "./assemblies/corralLayout";
import { Simulation, SimulatedBird, SimulatedFarmer, StormCamera, SuppliesCamera, EntitiesCamera } from "./simulation/Simulation";
import { useFarmControls } from "@/iagro/use-cases/dashboard/data/farmControls";
import { useSimulationGatePose, useSimulationSupplyLevel, useSimulationWaterValve } from "./simulation/simulationContext";
import { isBird } from "./simulation/stageRuntime";

import SystemConnectivity, { ConnectivityCamera, CorralWiring, type ConnectivityView } from "./SystemConnectivity";
import { AirQualityCamera, AirQualityHeat } from "./AirQualityPresentation";
import { CorralHeatContext } from "../state/terrainTextureTuning";
import { useStages } from "../state/stagesStore";

const storyWarmups = new WeakMap<WebGLRenderer, Promise<void>>();
const reportStoryPreparationError = (error: string | Error) => console.error("Story preparation failed", error);

function useStoryWarmup(gl: WebGLRenderer, prepare: (signal: AbortSignal) => Promise<void>) {
   useEffect(() => {
      const controller = new AbortController();
      // Prepare future variants one at a time, after yielding to the visible scene.
      const pending = (storyWarmups.get(gl) ?? Promise.resolve()).then(async () => {
         if (controller.signal.aborted) return;
         await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
         if (!controller.signal.aborted) await prepare(controller.signal);
      });
      storyWarmups.set(gl, pending.catch(error => {
         if (!controller.signal.aborted) reportStoryPreparationError(error);
      }));
      return () => controller.abort();
   }, [gl, prepare]);
}

function StoryModelPreload({ url }: { url: string }) {
   const asset = useGLTF(url);
   const { gl, scene, camera } = useThree();
   const prepare = useCallback((signal: AbortSignal) => prepareStoryModel(gl, scene, camera, asset.scene, signal), [gl, scene, camera, asset.scene]);
   useStoryWarmup(gl, prepare);
   return null;
}

export const EditorModels = memo(function EditorModels({ objects, simulation = false, sheltering, lanternIntensity = 1, corralMembers, corralRooms, corralWindows, corralWindowSides, poweredWindows, corralSections, raining, revealHouse, tabletLightColor }: { tabletLightColor?: string; revealHouse?: string; objects: SceneObject[]; simulation?: boolean; sheltering?: boolean; lanternIntensity?: number; corralMembers?: ReadonlySet<string>; corralRooms?: ReadonlyMap<string, string>; corralWindows?: ReadonlySet<string>; corralWindowSides?: ReadonlyMap<string, number>; poweredWindows?: ReadonlySet<string>; corralSections?: ReadonlyMap<string, CorralSection[]>; raining?: boolean }) {
   const gatePose = useSimulationGatePose();
   const windowPositions = useFarmControls(state => simulation ? state.windowPositions : undefined);
   const setWindowOpen = useFarmControls(state => state.setWindowOpen);
   const supplyLevel = useSimulationSupplyLevel();
   const waterValve = useSimulationWaterValve();
   const lamps = objectLanternPlacements(objects);
   // Progressive loading gives each batch a single object type. Only mount its appearance groups.
   const types = new Set(objects.map(object => object.object));
   const placements = (type: string, variant?: string, open?: boolean) => objects.filter((o) => o.object === type && (variant === undefined || o.variant === variant) && (open === undefined || !!o.open === open))
      .map((o) => ({ id: o.id, position: [o.position[0], o.position[1] + sandboxDimensions(objectSlot(o)).groundOffset * o.size, o.position[2]] as [number, number, number], rotationY: o.rotation * Math.PI / 180, scale: sandboxScale(objectSlot(o)), fanSpeed: resolvedAnimation(o), sensorWind: resolvedAnimation(o), cameraMotion: o.cameraMotion, cameraScan: o.cameraScan, cameraScanColor: o.cameraScanColor, cameraScanAngle: o.cameraScanAngle, cameraScanThickness: o.cameraScanThickness, sensorLedMode: o.sensorLedMode, sensorWindLines: o.sensorWindLines, fanLightOpacity: o.fanLightOpacity, fanDustAmount: o.fanDustAmount, animation: vegetationAnimation(resolvedAnimation(o)), windIntensity: o.windIntensity })).flatMap(p => {
         const sections = type === "enclosure" ? corralSections?.get(p.id) : undefined;
         return sections ? sections.map(section => {
            const position = [...p.position] as [number, number, number];
            position[section.axis] = section.coordinate;
            return { ...p, position, spanScale: section.span / (3 * p.scale) };
         }) : [p];
      });
   return <>
      {[...new Set(lamps.map(lamp => lamp.lightIntensity))].map(level => <ObjectAppearance key={level} group="path-lantern">
         <PathLantern placements={lamps.filter(lamp => lamp.lightIntensity === level)} intensity={lanternIntensity * level} />
      </ObjectAppearance>)}
      {types.has("rock") && <><ObjectAppearance group="rock"><RockInstances variant="plain" placements={placements("rock", "plain")} /></ObjectAppearance><ObjectAppearance group="rock-moss"><RockInstances variant="moss" placements={placements("rock", "moss")} /></ObjectAppearance></>}
      {types.has("tree") && <><ObjectAppearance group="tree"><TreeInstances variant="apple" placements={placements("tree", "apple")} /></ObjectAppearance><ObjectAppearance group="tree"><TreeInstances variant="peach" placements={placements("tree", "peach")} /></ObjectAppearance></>}
      {types.has("flowers") && <ObjectAppearance group="flowers"><FlowersInstances placements={placements("flowers")} /></ObjectAppearance>}
      {types.has("round-leaf") && <ObjectAppearance group="round-leaf"><CropPlantInstances variant="round-leaf" plants={placements("round-leaf")} /></ObjectAppearance>}
      {types.has("long-leaf") && <ObjectAppearance group="long-leaf"><CropPlantInstances variant="long-leaf" plants={placements("long-leaf")} /></ObjectAppearance>}
      {types.has("house") && <><ObjectAppearance group="house"><HouseInstances keepLightsMounted={simulation} revealId={revealHouse} variant="white-slate" placements={placements("house", "white-slate")} /></ObjectAppearance><ObjectAppearance group="house"><HouseInstances keepLightsMounted={simulation} revealId={revealHouse} variant="brick-terracotta" placements={placements("house", "brick-terracotta")} /></ObjectAppearance></>}
      {types.has("nesting-box") && (["soil", "straw", "eggs"] as const).map((v) => <ObjectAppearance group="nesting-box" key={v}><NestingBoxInstances key={v} variant={v} placements={placements("nesting-box", v)} /></ObjectAppearance>)}
      {(["sensor-01", "sensor-02", "sensor-camera"] as const).filter(type => types.has(type)).map(type => <ObjectAppearance group={type} key={type}>
         <SensorInstances type={type} placements={placements(type)} />
      </ObjectAppearance>)}
      {ENVIRONMENTAL_PROP_TYPES.filter(type => types.has(type)).map((type) => (
         type === "tools" ? (
            <ObjectAppearance group={type} key={type}>
               <EnvironmentalPropInstances type="tools" variant="tools-01" placements={placements("tools", "tools-01")} />
               <EnvironmentalPropInstances type="tools" variant="tools-02" placements={placements("tools", "tools-02")} />
               <EnvironmentalPropInstances type="tools" variant="tools-01" placements={placements("tools", undefined)} />
            </ObjectAppearance>
         ) : (
            <ObjectAppearance group={type} key={type}>
               <EnvironmentalPropInstances type={type} placements={placements(type)} />
            </ObjectAppearance>
         )
      ))}
      {types.has("enclosure") && SANDBOX_VARIANTS.enclosure!.filter(({ id }) => objects.some(object => object.object === "enclosure" && object.variant === id)).flatMap(({ id }) => [false, true].map(sheltered => <group key={`${id}-${sheltered}`}>
         <ObjectAppearance group="enclosure"><EnclosureInstances gatePose={simulation ? gatePose : undefined} variant={id as EnclosureVariant} sheltered={sheltered} corralRooms={corralRooms} corralWindows={corralWindows} corralWindowSides={corralWindowSides} poweredWindows={poweredWindows} windowPositions={windowPositions} onWindowChange={simulation ? setWindowOpen : undefined} raining={raining} placements={placements("enclosure", id, false).filter(p => !!corralMembers?.has(p.id) === sheltered)} /></ObjectAppearance>
         <ObjectAppearance group="enclosure"><EnclosureInstances gatePose={simulation ? gatePose : undefined} variant={id as EnclosureVariant} sheltered={sheltered} corralRooms={corralRooms} corralWindows={corralWindows} corralWindowSides={corralWindowSides} poweredWindows={poweredWindows} windowPositions={windowPositions} onWindowChange={simulation ? setWindowOpen : undefined} raining={raining} open placements={placements("enclosure", id, true).filter(p => !!corralMembers?.has(p.id) === sheltered)} /></ObjectAppearance>
      </group>))}
      {simulation && objects.filter(isBird).map(o => <SceneAssetBoundary key={o.id}><ObjectAppearance group={o.object} dissolveActor><SimulatedBird object={o} /></ObjectAppearance></SceneAssetBoundary>)}
      {simulation && objects.filter(o => o.object === "farmer").map(o => <SceneAssetBoundary key={o.id}><ObjectAppearance group="farmer" dissolveActor><SimulatedFarmer object={o} tabletLightColor={tabletLightColor} /></ObjectAppearance></SceneAssetBoundary>)}
      {objects.filter((o) => ["duck", "chicken", "farmer", "cube", "supply-system", "crop-cover"].includes(o.object) && !(simulation && (isBird(o) || o.object === "farmer"))).map((o) => <group key={o.id} userData={{ sceneObjectId: o.id }} position={o.position} rotation={[0, o.rotation * Math.PI / 180, 0]} scale={sandboxScale(objectSlot(o))}>
         <SceneAssetBoundary>
            {o.object === "duck" && <ObjectAppearance group="duck"><Duck surface={o.surface} animation={resolvedAnimation(o) as DuckAnimation} /></ObjectAppearance>}
            {o.object === "chicken" && (o.variant === "rooster" ? <ObjectAppearance group="chicken"><Rooster id={o.id} scale={1} animation={resolvedAnimation(o) as ChickenAnimation} /></ObjectAppearance> : <ObjectAppearance group="chicken"><Chicken id={o.id} scale={1} variant={o.variant === "black" ? "black" : o.variant === "brown" ? "brown" : "white"} animation={resolvedAnimation(o) as ChickenAnimation} /></ObjectAppearance>)}
            {o.object === "farmer" && <ObjectAppearance group="farmer"><Farmer id={o.id} scale={1} surface={o.surface} tabletLightColor={tabletLightColor} animation={resolvedAnimation(o) as FarmerAnimation} /></ObjectAppearance>}
            {o.object === "cube" && <ObjectAppearance group="cube"><TestCube /></ObjectAppearance>}
            {o.object === "crop-cover" && <ObjectAppearance group="crop-cover"><CropCover id={o.id} variant={o.variant === "garden" ? "garden" : "bed"} animation={resolvedAnimation(o) as CropCoverAnimation} rollerLift={o.rollerLift} edgeLift={o.edgeLift} sheltering={sheltering} /></ObjectAppearance>}
            {o.object === "supply-system" && <ObjectAppearance group="supply-system"><SupplySystem id={o.id} variant={o.variant === "corn" ? "corn" : "water"} animation={resolvedAnimation(o) as SupplyAnimation} readLevel={() => supplyLevel(o.id)} readValve={() => waterValve(o.id)} /></ObjectAppearance>}
         </SceneAssetBoundary>
      </group>)}
   </>;
}, (previous, next) => {
   const { objects: before, ...beforeOptions } = previous;
   const { objects: after, ...afterOptions } = next;
   return before.length === after.length && before.every((object, index) => object === after[index])
      && Object.entries(afterOptions).every(([key, value]) => beforeOptions[key as keyof typeof beforeOptions] === value);
});

function SceneCamera({ scene, objects }: { scene: Scenario; objects: SceneObject[] }) {
   const bounds = useBounds();
   const { camera, controls } = useThree();
   const focusId = useEditorStore((s) => s.focusId), revision = useEditorStore((s) => s.cameraRevision);
   useEffect(() => {
      // Wait for the default orbit so the initial eye and target are framed together.
      if (!controls) return;
      const object = objects.find((o) => o.id === focusId);
      if (object) {
         const d = sandboxDimensions(objectSlot(object)), span = Math.max(d.width, d.height, d.depth) * object.size;
         const center = new Vector3(...object.position).add(new Vector3(0, d.height * object.size / 2, 0));
         const padding = new Vector3(span, span, span);
         bounds.refresh(new Box3(center.clone().sub(padding), center.clone().add(padding))).clip().fit();
      } else {
         const distance = scene.tiles * TILE_SIZE;
         const terrainBounds = sceneBounds(scene);
         const centerX = (terrainBounds.minX + terrainBounds.maxX) * TILE_SIZE / 2;
         const centerZ = (terrainBounds.minZ + terrainBounds.maxZ) * TILE_SIZE / 2;
         camera.position.set(centerX + distance, distance, centerZ + distance);
         const orbit = controls as OrbitControls;
         orbit.target.set(centerX, 0, centerZ); orbit.update();
         const minX = (terrainBounds.minX - 0.5) * TILE_SIZE, maxX = (terrainBounds.maxX + 0.5) * TILE_SIZE;
         const minZ = (terrainBounds.minZ - 0.5) * TILE_SIZE, maxZ = (terrainBounds.maxZ + 0.5) * TILE_SIZE;
         bounds.refresh(new Box3(new Vector3(minX, -0.6, minZ), new Vector3(maxX, 3, maxZ))).clip().fit();
         // Tune the fitted default framing from the reference's 27% to 26%.
         camera.zoom *= 26 / 27;
         camera.updateProjectionMatrix();
      }
      // Camera framing runs on explicit requests, not on each object edit.
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [revision, scene.id, controls]);
   return null;
}

const groundPlane = new Plane(new Vector3(0, 1, 0), 0);

function TerrainHighlight({ scene, x, z, selected = false, color = scene.loading?.color ?? DEFAULT_LOADING.color, edge = scene.loading?.color ?? DEFAULT_LOADING.color, opacity }: { scene: Scenario; x: number; z: number; selected?: boolean; color?: string; edge?: string; opacity?: number }) {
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
      <meshBasicMaterial color={color} transparent opacity={opacity ?? (selected ? 0.38 : 0.16)} depthWrite={false} toneMapped={false} />
      <Edges color={edge} toneMapped={false} />
   </mesh>;
}

/** Draw plain purple mesh edges without postprocessing or lighting effects. */
function SelectedModelOutline({ id, color }: { id: string; color: string }) {
   const { scene } = useThree();
   const [overlay] = useState(() => new Group());
   const resources = useRef<{ traces: Map<Mesh, LineSegments>; material: LineBasicMaterial; matrix: Matrix4 } | null>(null);
   useEffect(() => {
      const current = { traces: new Map<Mesh, LineSegments>(), material: new LineBasicMaterial({ color, depthWrite: false, toneMapped: false }), matrix: new Matrix4() };
      resources.current = current;
      return () => {
         resources.current = null;
         current.traces.forEach((line) => line.geometry.dispose());
         overlay.clear();
         current.material.dispose();
      };
   }, [overlay, color]);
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

/** Keep weather animation renders local: terrain and model placement must not rebuild every frame. */
function SceneWeather({ scene: source, terrainScene, lightingOnly = false, effectsOnly = false, bloom = true, hourTransitionSeconds = 0, celestialBodies = false, celestialOpacity = .8, lightingSource, cameraFeed = false, onSkyGradient }: { scene: Scenario; terrainScene: Scenario; lightingOnly?: boolean; effectsOnly?: boolean; bloom?: boolean; hourTransitionSeconds?: number; celestialBodies?: boolean; celestialOpacity?: number; lightingSource?: Scenario["lighting"]; cameraFeed?: boolean; onSkyGradient?: (colors: string[]) => void }) {
   const hour = useTransitionHour(source.hour, hourTransitionSeconds);
   const scene = useMemo(() => ({ ...source, hour, lighting: resolveLighting(hour, lightingSource) }), [source, hour, lightingSource]);
   const infraredCorrals = useMemo(() => corralLayouts(source, source.objects), [source]);
   const debug = useCanvasDebug();
   const infraredEnabled = debugEffectEnabled(debug, "infrared");
   const infraredSettings = useMemo(() => ({ ...resolveInfrared(scene.atmosphere), ...(!infraredEnabled ? { mode: "off" as const } : {}) }), [scene.atmosphere, infraredEnabled]);
   const infraredSources = useMemo(() => infraredSettings.mode !== "off"
      ? new Set(scene.objects.filter(object => ["chicken", "duck", "farmer"].includes(object.object)).map(object => object.id))
      : undefined, [infraredSettings.mode, scene.objects]);
   const infraredLabels = useMemo(() => new Map(scene.objects.filter(object => ["chicken", "duck", "farmer"].includes(object.object))
      .map(object => [object.id, object.object === "farmer" ? "humano" as const : "ave" as const])), [scene.objects]);
   const effect = (name: Parameters<typeof debugEffectEnabled>[1]) => debugEffectEnabled(debug, name);
   const atmosphere = debugAtmosphere(scene.atmosphere, debug);
   const windy = windModeSettings(atmosphere.windMode);
   const particleWind = windy?.particles ?? atmosphere.particles.wind;
   const sky = useWeatherTransition(atmosphere.weather, atmosphere.fog);
   const rainFogColor = tintForWeather(resolveTimeOfDay(scene.hour).sky[2], sky);
   const fogOpacity = sky.fog > 0.005 ? sky.fog : 0;
   // Only the inputs that decide puddle spots; unrelated edits (hour, lighting) keep the same list.
   // eslint-disable-next-line react-hooks/exhaustive-deps
   const puddles = useMemo(() => withSatellites(scene, resolvePuddles(scene)), [scene.puddles, scene.objects, scene.terrainCells, scene.tiles, scene.bounds, scene.relief, scene.seed, scene.terrainStyle, scene.undulation]);
   const groundDustAmount = atmosphere.groundDust;
   const showGroundDust = effect("groundDust") && groundDustAmount > 0.001;
   const visiblePuddles = useMemo(() => puddles.filter(puddle => scenarioSurface(terrainScene, puddle.x, puddle.z).present), [puddles, terrainScene]);
   const lightBounds = sceneBounds(scene);
   const shadowExtent = Math.max(lightBounds.maxX - lightBounds.minX + 1, lightBounds.maxZ - lightBounds.minZ + 1) * TILE_SIZE * 0.78;
   // Weather meshes stay mounted and warm invisibly once, then skip rendering while idle.
   return <>
      {!effectsOnly && (effect("lighting") ? <TimeOfDayLighting hour={scene.hour} settings={scene.lighting} weather={sky} shadowExtent={shadowExtent}
         onSkyGradient={onSkyGradient} shadowCenter={[(lightBounds.minX + lightBounds.maxX) * TILE_SIZE / 2, (lightBounds.minZ + lightBounds.maxZ) * TILE_SIZE / 2]} /> : <UnlitLighting onSkyGradient={onSkyGradient} />)}
      {!effectsOnly && celestialBodies && atmosphere.weather !== "overcast" && effect("lighting") && <CelestialBodies hour={hour} opacity={celestialOpacity} bounds={[lightBounds.minX * TILE_SIZE, lightBounds.maxX * TILE_SIZE, lightBounds.minZ * TILE_SIZE, lightBounds.maxZ * TILE_SIZE]} extent={shadowExtent} center={[(lightBounds.minX + lightBounds.maxX) * TILE_SIZE / 2, (lightBounds.minZ + lightBounds.maxZ) * TILE_SIZE / 2]} />}
      {!lightingOnly && <>
      {cameraFeed && <FarmCameraFeed settings={infraredSettings} subjects={infraredLabels} corrals={infraredCorrals} infraredAvailable={infraredEnabled} />}
      {effect("rain") && <Rain weather={sky} tiles={scene.tiles} seed={scene.seed} wind={particleWind} amount={sky.rainAmount} density={sky.rainDensity} />}
      {effect("hail") && <Hail weather={sky} scene={terrainScene} amount={sky.hailAmount} />}
      {effect("puddles") && !debug?.dryWater && <Puddles weather={sky} scene={terrainScene} puddles={visiblePuddles} amount={sky.rainAmount} />}
      {effect("mist") && <Mist weather={sky} hour={scene.hour} tiles={scene.tiles} color={rainFogColor} opacity={fogOpacity} seed={scene.seed} />}

      {(atmosphere.effects.enabled || showGroundDust || infraredSources) && <SceneEffects bloom={bloom} infraredCorrals={infraredCorrals} infraredSources={infraredSources} infraredSettings={infraredSettings} infraredLabels={infraredLabels} weather={sky} enabled={atmosphere.effects.enabled && !infraredSources} intensity={atmosphere.effects.intensity} aoIntensity={atmosphere.effects.aoIntensity} grain={atmosphere.effects.grain} smoothing={atmosphere.effects.smoothing} hour={scene.hour} wind={particleWind} seed={scene.seed} sunColor={scene.lighting?.color} sunlight={sky.sunlight}>
         {showGroundDust && !infraredSources && <GroundDust weather={sky} scene={terrainScene} amount={groundDustAmount} wind={particleWind} daylight={1 - resolveTimeOfDay(scene.hour).stars} />}
      </SceneEffects>}
      </>}
      {!effectsOnly && effect("fog") && <RainFog weather={sky} hour={scene.hour} color={rainFogColor} opacity={fogOpacity} size={scene.tiles * TILE_SIZE} />}
   </>;
}

export default function EditorScene({ scene: authoredScene, interactive = false, simulation = false, connectivityView, cameraScope, automaticCamera = true, hourTransitionSeconds = 0, celestialBodies = false, celestialOpacity = .8, onSkyGradient }: { scene: Scenario; interactive?: boolean; simulation?: boolean; connectivityView?: ConnectivityView; cameraScope?: string; automaticCamera?: boolean; hourTransitionSeconds?: number; celestialBodies?: boolean; celestialOpacity?: number; onSkyGradient?: (colors: string[]) => void }) {
   const airQualityShot = useStages(s => simulation && !interactive ? s.database.scenarios[s.active.scenario].find(stage => stage.id === s.active.stage)?.airQualityShot : undefined);
   const [airCorralOpen, setAirCorralOpen] = useState(false);
   const scene = useMemo(() => ({ ...authoredScene, lighting: resolveLighting(authoredScene.hour, authoredScene.lighting) }), [authoredScene]);
   const debug = useCanvasDebug();
   const loading = useLoadingSession();
   const orbit = useThree(state => state.controls) as OrbitControls | null;
   const previousCamera = useRef({ scope: cameraScope, automatic: automaticCamera });
   useLayoutEffect(() => {
      if (!orbit || loading?.ready === false) return;
      const previous = previousCamera.current;
      previousCamera.current = { scope: cameraScope, automatic: automaticCamera };
      if (!automaticCamera || (previous.automatic && previous.scope === cameraScope)) return;
      // Restore the saved orbit before the scripted camera captures its starting shot.
      const damping = orbit.enableDamping;
      orbit.enableDamping = false;
      orbit.update();
      orbit.reset();
      orbit.enableDamping = damping;
   }, [orbit, loading?.ready, cameraScope, automaticCamera]);
   const geometryScene = useGeometryScene(scene);
   const authoredCorrals = useMemo(() => corralLayouts(geometryScene, geometryScene.objects), [geometryScene]);
   const supportScene = useMemo(() => corralGroundScene(geometryScene, authoredCorrals), [geometryScene, authoredCorrals]);
   const corralBases = useMemo(() => new Map(authoredCorrals.flatMap(c => c.members.map(id => [id, c.floorY ?? 0] as const))), [authoredCorrals]);
   const optimization = useSceneOptimization(geometryScene);
   const terrainScene = optimization.renderedScene;
   const residencyRevision = useMemo(() => [terrainScene, optimization.showOutlines, scene.objects], [terrainScene, optimization.showOutlines, scene.objects]);
   useOptimizationResidency(residencyRevision);
   const fanEffects = debugEffectEnabled(debug, "fanEffects");
   const sensorEffects = debugEffectEnabled(debug, "sensorEffects");
   // Weather does not change object visibility or the placement buffers.
   // eslint-disable-next-line react-hooks/exhaustive-deps
   const displayedObjects = useMemo(() => debug ? debugScenario(scene, debug).objects : scene.objects, [scene.objects, debug?.hiddenLayers, debug?.hiddenGroups, fanEffects, sensorEffects]);
   const effect = (name: Parameters<typeof debugEffectEnabled>[1]) => debugEffectEnabled(debug, name);
   const lampsEnabled = !debug || debugObjectEnabled(debug, "path-lantern");
   const drag = useRef<{ offset: [number, number, number]; origin: SceneObject["position"]; plane: Plane; axis?: DragAxis } | null>(null);
   const { camera } = useThree();
   const [hover, setHover] = useState<[number, number] | null>(null);
   const state = useEditorStore();
   const { terrain, isRiverCell, isLandCell, hasRiverCells } = useMemo(
      () => sceneTerrainInputs(geometryScene, supportScene, terrainScene), [geometryScene, supportScene, terrainScene]);
   const { cellAt, heightAt, tileType } = terrain;
   const prebuiltKey = useMemo(() => terrainPackageKey(geometryScene, terrainScene), [geometryScene, terrainScene]);
   const groundHeight = (o: SceneObject) => corralBases.get(o.id) ?? objectTerrainSupport(supportScene, o).height;
   const atmosphere = debugAtmosphere(scene.atmosphere, debug);
   const windy = windModeSettings(atmosphere.windMode);
   // Editor interactions use the selected mode; animated values stay inside SceneWeather.
   const sky = weatherSettings(atmosphere.weather);
   const tabletSky = resolveTimeOfDay(scene.hour);
   const tabletLightColor = `#${new Color(tintForWeather(tabletSky.hemisphere.sky, sky))
      .lerp(new Color(tintForWeather(tabletSky.sun.color, sky)), sky.sun * .45)
      .lerp(new Color("#ffffff"), .45).getHexString()}`;
   const particleWind = windy?.particles ?? atmosphere.particles.wind;
   const visible = useMemo(() => displayedObjects.filter((o) => !interactive || !state.isolated || editorLayer(o) === state.layer), [displayedObjects, interactive, state.isolated, state.layer]);
   const renderDraft = state.draft && interactive && (!debug || debugObjectEnabled(debug, state.draft.object, debugGroup(state.draft))) ? state.draft : undefined;
   const objects = useMemo(() => (renderDraft ? [...visible.filter((o) => o.id !== renderDraft.id), renderDraft] : visible).map(o => mountSensorOnNearbyWall(geometryScene, o)), [visible, renderDraft, geometryScene]);
   const objectsById = useMemo(() => new Map(objects.map(object => [object.id, object])), [objects]);
   // Ground support depends on terrain, never on the animated atmosphere.
   // Grounding is cached only for the current terrain and structural floor heights.
   // eslint-disable-next-line react-hooks/exhaustive-deps
   const groundedCache = useMemo(() => new WeakMap<SceneObject, SceneObject>(), [supportScene, corralBases]);
   const groundObject = useCallback((object: SceneObject) => {
      let grounded = groundedCache.get(object);
      if (!grounded) {
         grounded = { ...object, position: [object.position[0], object.position[1] + (corralBases.get(object.id) ?? objectTerrainSupport(supportScene, object).height), object.position[2]] };
         groundedCache.set(object, grounded);
      }
      return grounded;
   }, [groundedCache, corralBases, supportScene]);
   const groundedObjects = useMemo(() => objects.map(groundObject), [objects, groundObject]);
   const networkHouse = groundedObjects.find(object => object.object === "house");
   const networkCorral = authoredCorrals[0];
   const heatCorral = airQualityShot ? networkCorral : undefined;
   const corralHeat = useMemo(() => heatCorral ? {
      bounds: new Uniform(new Vector4(heatCorral.x, heatCorral.z, heatCorral.width / 2, heatCorral.depth / 2)),
      structure: new Uniform(0), contents: new Uniform(0),
      grid: new Uniform(0), floorY: new Uniform(heatCorral.floorY ?? 0),
   } : null, [heatCorral]);
   // eslint-disable-next-line react-hooks/exhaustive-deps
   const optimizedObjects = useMemo(() => partitionOptimizedObjects(groundedObjects, optimization), [groundedObjects, optimization.reduced, optimization.functional, optimization.renderedScene, optimization.showOutlines, optimization.keep.minX, optimization.keep.maxX, optimization.keep.minZ, optimization.keep.maxZ]);
   const corrals = useMemo(() => corralLayouts(geometryScene, geometryScene.objects.map(groundObject)), [geometryScene, groundObject]);
   const wiredCorral = corrals[0];
   const wiring = useMemo(() => wiredCorral && corralWiringLayout(wiredCorral, geometryScene.objects), [wiredCorral, geometryScene.objects]);
   const poweredWindows = wiring?.windows;
   const corralSections = useMemo(() => new Map(corrals.flatMap(c => c.sections ?? [])), [corrals]);
   const corralMembers = useMemo(() => new Set(corrals.flatMap(corral => corral.members)), [corrals]);
   const corralRooms = useMemo(() => new Map(corrals.flatMap(corral => corral.members.map(id => [id, corral.id] as const))), [corrals]);
   const corralWindows = useMemo(() => new Set(corrals.flatMap(corral => corral.windows ?? [])), [corrals]);
   const corralWindowSides = useMemo(() => new Map(corrals.flatMap(c => c.windowSides ?? [])), [corrals]);
   const mountedIds = useMemo(() => new Set(optimizedObjects.solid.map(o => o.id)), [optimizedObjects.solid]);
   const lanterns = lampsEnabled ? pathLanternPlacements(optimizedObjects.solid, scene.lanterns) : [];
   const lanternEditing = interactive && state.mode === "global" && state.lanternEdit && state.navigationTool === "edit" && state.ready && !state.busy;
   const active = objectsById.get(renderDraft?.id ?? state.selectedId ?? "");
   const valid = active ? canPlace(active, scene.objects, scene.tiles, scene.bounds) && objectTerrainSupport(scene, active).supportsObjects : true;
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
      if (gesture?.axis === "y") {
         const step = o.object === "sensor-camera" ? .05 : .5;
         position[1] = Math.max(-10, Math.min(30, Math.round((p.y + gesture.offset[1]) / step) * step));
      }
      const moved = { ...o, position };
      s.set({ draft: gesture?.axis === "y" ? moved : mountSensorOnNearbyWall(scene, mountLanternOnNearbyPost(scene, moved)) });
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
   const litterPainting = interactive && state.mode === "global" && state.navigationTool === "edit" && state.litterPaint !== "off";
   const [litterDraft, setLitterDraft] = useState<Record<string, boolean> | null>(null);
   const litterZones = useMemo(() => litterDraft ?? resolveLitterZones(terrainScene), [litterDraft, terrainScene]);
   const litterScene = useMemo(() => {
      const terrainCells = { ...terrainScene.terrainCells };
      for (const [key, cell] of Object.entries(supportScene.terrainCells ?? {})) {
         if (terrainCells[key]?.present !== false) terrainCells[key] = cell;
      }
      return { ...terrainScene, terrainCells };
   }, [terrainScene, supportScene.terrainCells]);
   const litterRenderScene = useMemo(() => ({ ...litterScene, penLitter: { ...(geometryScene.penLitter ?? DEFAULT_PEN_LITTER), zones: litterZones } }), [litterScene, geometryScene.penLitter, litterZones]);

   const litterStroke = useRef<{ scenarioId: Scenario["id"]; zones: Record<string, boolean>; settings: NonNullable<Scenario["penLitter"]> } | null>(null);
   const paintLitter = (e: ThreeEvent<PointerEvent>) => {
      const s = useEditorStore.getState(), stroke = litterStroke.current;
      if (!stroke || stroke.scenarioId !== s.scenarioId || s.litterPaint === "off" || s.navigationTool !== "edit") return;
      e.stopPropagation();
      const ix = Math.round(e.point.x / TILE_SIZE), iz = Math.round(e.point.z / TILE_SIZE);
      let changed = false;
      for (let x = ix - s.litterBrush; x <= ix + s.litterBrush; x++) for (let z = iz - s.litterBrush; z <= iz + s.litterBrush; z++) {
         if (!scenarioSurface(scene, x * TILE_SIZE, z * TILE_SIZE).supportsObjects) continue;
         const key = `${x},${z}`, enabled = s.litterPaint === "paint";
         if (!!stroke.zones[key] === enabled) continue;
         if (enabled) stroke.zones[key] = true; else delete stroke.zones[key];
         changed = true;
      }
      if (changed) setLitterDraft({ ...stroke.zones });
   };
   const startLitter = (e: ThreeEvent<PointerEvent>) => {
      const s = useEditorStore.getState();
      if (e.button !== 0 || !s.ready || s.busy) return;
      e.stopPropagation();
      litterStroke.current = { scenarioId: scene.id, zones: { ...resolveLitterZones(scene) }, settings: scene.penLitter ?? DEFAULT_PEN_LITTER };
      paintLitter(e);
   };
   useEffect(() => {
      const end = () => {
         const stroke = litterStroke.current; if (!stroke) return;
         litterStroke.current = null; setLitterDraft(null);
         const s = useEditorStore.getState();
         if (s.scenarioId === stroke.scenarioId) s.patchScenario({ penLitter: { ...stroke.settings, zones: stroke.zones } });
      };
      window.addEventListener("pointerup", end); window.addEventListener("pointercancel", end);
      return () => { window.removeEventListener("pointerup", end); window.removeEventListener("pointercancel", end); };
   }, []);
   useEffect(() => { litterStroke.current = null; setLitterDraft(null); }, [scene.id]);
   const hailPainting = interactive && state.mode === "global" && state.hailPaint !== "off" && sky.hail;
   const [hailDraft, setHailDraft] = useState<NonNullable<Scenario["hailZones"]> | null>(null);
   const hailStroke = useRef<NonNullable<Scenario["hailZones"]> | null>(null);
   const paintHail = (e: ThreeEvent<PointerEvent>) => {
      const s = useEditorStore.getState(), stroke = hailStroke.current;
      if (!stroke || s.hailPaint === "off") return;
      const ix = Math.round(e.point.x / TILE_SIZE), iz = Math.round(e.point.z / TILE_SIZE), b = sceneBounds(scene);
      let changed = false;
      for (let x = ix - s.hailBrush; x <= ix + s.hailBrush; x++) for (let z = iz - s.hailBrush; z <= iz + s.hailBrush; z++) {
         if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ || scene.terrainCells?.[`${x},${z}`]?.present === false) continue;
         const key = `${x},${z}`, next = s.hailPaint === "erase" ? undefined : s.hailPaint;
         if (stroke[key] === next) continue;
         if (next) stroke[key] = next; else delete stroke[key];
         changed = true;
      }
      if (changed) setHailDraft({ ...stroke });
   };
   const startHail = (e: ThreeEvent<PointerEvent>) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      hailStroke.current = { ...scene.hailZones };
      paintHail(e);
   };
   useEffect(() => {
      const end = () => {
         const stroke = hailStroke.current; if (!stroke) return;
         hailStroke.current = null; setHailDraft(null);
         useEditorStore.getState().patchScenario({ hailZones: Object.keys(stroke).length ? stroke : undefined });
      };
      window.addEventListener("pointerup", end);
      return () => window.removeEventListener("pointerup", end);
   }, []);
   const editPuddle = (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      const s = useEditorStore.getState();       if (!s.ready || s.busy || e.button !== 0 || e.delta > 4) return;
      const { x, z } = e.point, current = resolvePuddles(scene);
      const hit = current.findIndex((p) => Math.hypot(p.x - x, p.z - z) <= p.radius + 0.15);
      if (hit >= 0) { s.patchScenario({ puddles: current.filter((_, i) => i !== hit) }); return; }
      // A random size each time; if it does not fit, try the smallest one.
      const radius = [randomPuddleRadius(), PUDDLE_RADIUS[0]].find((r) => canPlacePuddle(scene, x, z, r, true));
      if (current.length >= MAX_PUDDLES || radius === undefined) {
         useEditorStore.setState({ status: "No se puede crear un charco aquí (fuera del terreno o límite de charcos)" }); return;
      }
      s.patchScenario({ puddles: [...current, { x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, radius }] });
   };
   const previewLimit = !debug?.hideLoadingInterface && !loading?.cached && loading?.settings.points ? loading.settings.maxPoints : 0;
   const terrainPreview = useMemo(() => terrainLoadingPreview(terrainScene, previewLimit), [terrainScene, previewLimit]);
   const batches = useMemo(() => loadingObjectBatches(optimizedObjects.solid), [optimizedObjects.solid]);
   const previews = useMemo(() => new Map(batches.map(batch => [batch.id, objectLoadingPreview(batch.objects, previewLimit)])), [batches, previewLimit]);
   const parts: LoadingPart[] = [{ id: "terrain", stage: "terrain", preview: terrainPreview, node: <>
         <group onClick={interactive && state.mode === "global" && state.puddleEdit && sky.rain ? editPuddle : interactive && state.mode === "terrain" ? paint : undefined} onPointerDown={litterPainting ? startLitter : hailPainting ? startHail : undefined} onPointerLeave={interactive && state.mode === "terrain" ? () => setHover(null) : undefined} onPointerMove={litterPainting ? paintLitter : hailPainting ? paintHail : interactive && state.mode === "terrain" && state.navigationTool === "edit" ? (event) => {
            const ix = Math.round(event.point.x / TILE_SIZE), iz = Math.round(event.point.z / TILE_SIZE);
            setHover((previous) => previous?.[0] === ix && previous?.[1] === iz ? previous : [ix, iz]);
         } : undefined}>{scene.terrainStyle === "illustrated"
            ? <SceneAssetBoundary><ModularTerrain {...terrain} prebuiltKey={prebuiltKey} /></SceneAssetBoundary>
            : <>
               <Terrain tiles={scene.tiles} cellAt={cellAt} includeCell={isLandCell} relief={scene.relief} seed={scene.seed} heightAt={heightAt} tileType={tileType} gap={scene.gap ?? 0.035} stones={scene.stones ?? 0} pathStones={scene.pathStones} />
               {hasRiverCells && <SceneAssetBoundary><ModularTerrain {...terrain} includeCell={isRiverCell} prebuiltKey={prebuiltKey} /></SceneAssetBoundary>}
            </>}</group>
         <BaseBg scene={terrainScene} offset={scene.baseBgOffset} thickness={scene.baseBgThickness} />
   </> }];
   for (const batch of batches) parts.push({ id: batch.id, stage: batch.stage, preview: previews.get(batch.id)!, node:
      <EditorModels tabletLightColor={batch.objects.some(object => object.object === "farmer") ? tabletLightColor : undefined} revealHouse={connectivityView ? networkHouse?.id : undefined} objects={batch.objects} simulation={simulation && !interactive} corralSections={corralSections} corralMembers={corralMembers} corralRooms={corralRooms} corralWindows={corralWindows} corralWindowSides={corralWindowSides} poweredWindows={poweredWindows} raining={sky.rain} lanternIntensity={scene.lighting?.lanternIntensity} sheltering={atmosphere.weather === "hail" || atmosphere.weather === "hailstorm"} /> });
   if (!debug?.hiddenLayers.includes("structures") && !debug?.hiddenGroups.includes("enclosure")) {
      parts.push({ id: "corral-roofs", stage: "structures", preview: terrainPreview, node: <ObjectAppearance group="enclosure">
         {corrals.filter(corral => corral.members.some(id => mountedIds.has(id))).map(layout => <CorralShelter key={`${airQualityShot ? "air" : "default"}:${layout.id}`} layout={layout} previewInside={airQualityShot && layout.id === networkCorral?.id ? airQualityShot === "corral" || airCorralOpen : connectivityView === "farm" && layout.id === networkCorral?.id ? true : undefined} />)}
      </ObjectAppearance> });
   }
   parts.push({ id: "decoration", stage: "environment", preview: terrainPreview, node: <>
         {scene.stoneBorder && !optimization.functional && !debug?.hideBorders && !debug?.hiddenLayers.includes("environment") && <TerrainStoneBorder scene={optimization.borderScene} />}
         {!debug?.plainGround && !debug?.hiddenLayers.includes("environment") && !debug?.hiddenGroups.includes("pen-litter") && <PenLitter scene={litterRenderScene} />}
         <OptimizationOutlines objects={optimizedObjects.outlined} color={scene.loading?.color ?? DEFAULT_LOADING.color} lineWidth={optimization.lineWidth} corralMembers={corralMembers}
            corrals={optimization.showOutlines ? corrals.filter(corral => !corral.members.some(id => mountedIds.has(id))) : []} />
         <PathLantern placements={lanterns} intensity={scene.lighting?.lanternIntensity} />
   </> });
   parts.push({ id: "atmosphere", stage: "atmosphere", preview: terrainPreview, node: <>
      <SceneWeather scene={scene} terrainScene={terrainScene} effectsOnly bloom={!connectivityView} hourTransitionSeconds={hourTransitionSeconds} lightingSource={authoredScene.lighting} cameraFeed={simulation && !interactive} />
      {effect("particles") && atmosphere.particles.enabled && atmosphere.particles.amount > 0 && <WindParticles tiles={scene.tiles} hour={scene.hour} amount={Math.min(1, atmosphere.particles.amount * (windy?.amount ?? 1))} wind={particleWind} seed={scene.seed} lighting={scene.lighting} />}
   </> });
   parts.sort((a, b) => LOADING_STAGES.indexOf(a.stage) - LOADING_STAGES.indexOf(b.stage));
   return <Simulation objects={groundedObjects} enabled={simulation && !interactive}><InfraredResultContext.Provider value={resolveInfrared(atmosphere).mode === "result"}><InfraredVisionContext.Provider value={resolveInfrared(atmosphere).mode === "scanning"}><WindModeContext.Provider value={windy}><CorralHeatContext.Provider value={corralHeat}>
      <SceneWeather scene={scene} terrainScene={terrainScene} lightingOnly hourTransitionSeconds={hourTransitionSeconds} lightingSource={authoredScene.lighting} celestialBodies={celestialBodies} celestialOpacity={celestialOpacity} onSkyGradient={onSkyGradient} />
      <Bounds key={scene.id} fit={!interactive} clip={!interactive} margin={1.15}>
         <ProgressiveScene key={scene.id} parts={parts} postprocessing={effect("toneMapping") || atmosphere.effects.enabled || atmosphere.groundDust > 0} />
         {effect("lanternLights") && <PathLanternLights scene={terrainScene} placements={[...lanterns, ...objectLanternPlacements(optimizedObjects.solid)]} hour={scene.hour} intensity={scene.lighting?.lanternIntensity} />}
         {lanternEditing && lanternPostOptions(groundedObjects, scene.lanterns).map(({ placement, anchor }) => {
            const installed = lanterns.some(lantern => lantern.id === placement.id) || scene.objects.some(object => object.id === placement.id);
            const [x, y, z] = placement.position!;
            return <mesh key={placement.id} position={[x, y + 0.42 * (placement.scale ?? 1), z]} renderOrder={10}
               onClick={event => {
                  if (event.button !== 0 || event.delta > 4) return;
                  event.stopPropagation();
                  const anchors = scene.lanterns ?? [...PATH_LANTERN_ANCHORS];
                  const fence = scene.objects.find(object => object.id === anchor.fenceId)!;
                  const raw = pathLanternPlacements([fence], [anchor])[0];
                  state.patchScenario({ lanterns: anchors.filter(item => item.fenceId !== anchor.fenceId || item.end !== anchor.end),
                     objects: installed ? scene.objects.filter(object => object.id !== placement.id)
                        : [...scene.objects, { id: placement.id, object: "path-lantern", position: raw.position!, rotation: fence.rotation, size: fence.size, free: true }] });
               }}>
               <sphereGeometry args={[0.22 * (placement.scale ?? 1), 12, 8]} />
               <meshBasicMaterial color={installed ? "#fbbf24" : (scene.loading?.color ?? DEFAULT_LOADING.color)} transparent opacity={0.7} depthTest={false} toneMapped={false} />
            </mesh>;
         })}
         <SceneCamera scene={scene} objects={groundedObjects} />
         {wiring && optimizedObjects.solid.some(object => wiring.windows.has(object.id) || object.id === wiring.fan?.id)
            && <CorralWiring layout={wiring} corral={wiredCorral} objects={optimizedObjects.solid} />}
         {connectivityView && <SystemConnectivity view={connectivityView} objects={groundedObjects} accessPoint={wiring?.accessPoint} house={networkHouse} />}
      </Bounds>
      {simulation && loading?.ready !== false && <ScenePreparationBoundary onError={reportStoryPreparationError}>
         {[farmerModelUrl, henModelUrl, roosterModelUrl, duckModelUrl].map(url => <SceneAssetBoundary key={url}><StoryModelPreload url={url} /></SceneAssetBoundary>)}
      </ScenePreparationBoundary>}
      {loading?.ready !== false && heatCorral && <AirQualityHeat cooling={airQualityShot === "corral"} objects={optimizedObjects.solid} />}
      {loading?.ready !== false && <Fragment key={cameraScope}>
         {automaticCamera && !connectivityView && <StormCamera />}
         {automaticCamera && <ConnectivityCamera view={connectivityView} corral={networkCorral} house={networkHouse} />}
         <AirQualityCamera mode={airQualityShot} corral={networkCorral} house={networkHouse} onReveal={setAirCorralOpen} automatic={automaticCamera} />
         {automaticCamera && !connectivityView && <SuppliesCamera />}
         {automaticCamera && !connectivityView && <EntitiesCamera />}
      </Fragment>}
      {litterPainting && Object.entries(litterDraft ?? resolveLitterZones(scene)).filter(([, enabled]) => enabled).map(([key]) => {
         const [x, z] = key.split(",").map(Number);
         return <TerrainHighlight key={`litter-${key}`} scene={scene} x={x} z={z} selected color="#d6aa45" edge="#ffe09b" opacity={0.3} />;
      })}
      {interactive && state.mode === "global" && state.hailPaint !== "off" && Object.entries(hailDraft ?? scene.hailZones ?? {}).map(([key, zone]) => {
         const [x, z] = key.split(",").map(Number);
         return zone === "allow"
            ? <TerrainHighlight key={key} scene={scene} x={x} z={z} selected />
            : <TerrainHighlight key={key} scene={scene} x={x} z={z} selected color="#ef4444" edge="#f87171" opacity={0.42} />;
      })}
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
         {state.mode === "placement" && visible.map((source) => {
            // Picking and dragging must use the mounted transform shown by the renderer.
            const o = objectsById.get(source.id) ?? source;
            const b = footprint(o), d = sandboxDimensions(objectSlot(o));
            const editable = editorLayer(o) === state.layer;
            const height = corralMembers.has(o.id) ? CORRAL_WALL_HEIGHT : d.height;
            return <mesh key={o.id} position={[o.position[0] + (b.minX + b.maxX) / 2, o.position[1] + groundHeight(o) + height * o.size / 2, o.position[2] + (b.minZ + b.maxZ) / 2]}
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
               <boxGeometry args={[Math.max(0.2, b.maxX - b.minX), Math.max(0.2, height * o.size), Math.max(0.2, b.maxZ - b.minZ)]} /><meshBasicMaterial visible={false} />
            </mesh>;
         })}
         {active && (() => { const b = footprint(active); return <mesh position={[active.position[0] + (b.minX + b.maxX) / 2, groundHeight(active) + 0.035, active.position[2] + (b.minZ + b.maxZ) / 2]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
            <planeGeometry args={[b.maxX - b.minX, b.maxZ - b.minZ]} /><meshBasicMaterial color={valid ? (scene.loading?.color ?? DEFAULT_LOADING.color) : "#ff5555"} transparent opacity={0.48} depthWrite={false} toneMapped={false} /><Edges color={valid ? (scene.loading?.color ?? DEFAULT_LOADING.color) : "#ff5555"} lineWidth={2} toneMapped={false} />
         </mesh>; })()}
         {active && <SelectedModelOutline color={scene.loading?.color ?? DEFAULT_LOADING.color} key={active.id} id={active.id} />}
         {state.mode === "placement" && active && (!state.draft || state.dragging) && <EditorGizmo object={{ ...active, position: [active.position[0], active.position[1] + groundHeight(active), active.position[2]] }} onDragStart={(event, axis) => beginDrag(active, event, axis)} onDragMove={move} onDragEnd={finish} />}
      </>}
   </CorralHeatContext.Provider></WindModeContext.Provider></InfraredVisionContext.Provider></InfraredResultContext.Provider></Simulation>;
}


