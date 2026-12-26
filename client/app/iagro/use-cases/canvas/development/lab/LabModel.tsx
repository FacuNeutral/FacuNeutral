import { colors as diamondColors, diamondGeometry } from "@/main/background/diamond";
import BrainLabMesh from "./BrainLabMesh";
import PortraitLabMesh from "./PortraitLabMesh";
import { PhoneStudio } from "../../ui/PhoneRenderer";
import PhoneModel from "../../objects/primary/phone/PhoneModel";
import { useCanvasDebug, debugObjectEnabled } from "../debug/debugOptions";
import { EditorModels } from "../../scene/EditorScene";
import { corralWiringLayout, corralGroundScene, corralLayouts } from "../../scene/assemblies/corralLayout";
import type { Scenario } from "../../data/scenarioSchema";
import type { SceneObject } from "../../data/scenarioSchema";
import LoadingPoints from "../../core/LoadingPoints";
import { LoadingHologramModel } from "../../core/LoadingHologram";
import { CelestialBody } from "../../environment/lighting/CelestialBodies";
import { surfacePoints } from "../../core/loadingSurface";
import { HOUSE_MODELS } from "../../objects/primary/house/houseModel";
import { Color, Group as LoadingGroup, Mesh as LoadingMesh } from "three";
import { useThree } from "@react-three/fiber";
import ObjectAppearance from "../../shared/ObjectAppearance";
import { OptimizationGhost } from "../../scene/SceneOptimization";
import { objectTextureGroup } from "../../state/terrainTextureTuning";
//* @type Component
//* @context Canvas
//* @utility Renders one model at the origin of the lab, grounded and scaled like the sandbox does.

import Workshop from "@/main/background/Workshop";
import CityPreview from "@/main/background/CityPreview";
import { StoneFountain } from "@/main/background/StoneFountain";
import { FujiLakeside } from "@/main/background/FujiLakeside";
import { FujiLandscape } from "@/main/background/FujiLandscape";
import Terrain from "../../scene/terrain/Terrain";
import PenLitter from "../../objects/environmental/pen-litter/PenLitter";
import Puddles from "../../environment/weather/Puddles";
import type { LabModel as LabModelDefinition } from "./labCatalog";
import ModularTerrain from "../../scene/terrain/ModularTerrain";
import TerrainStoneBorder from "../../scene/terrain/TerrainStoneBorder";
import { createModularTile } from "../../scene/terrain/modularTilePresets";
import PathLantern from "../../objects/primary/path-lantern/PathLantern";
import PathLanternLights from "../../environment/lighting/PathLanternLights";
import { undulatingCell } from "../../scene/terrain/terrainSurface";
import type { GroundTileType } from "../../scene/terrain/terrain.types";
import { forwardRef, useEffect, useMemo } from "react";
import type { Group } from "three";
import type { ChickenAnimation } from "../../objects/entities/chicken/Chicken.types";
import Duck from "../../objects/entities/duck/Duck";
import type { DuckAnimation } from "../../objects/entities/duck/Duck.types";
import Chicken from "../../objects/entities/chicken/Chicken";
import Rooster from "../../objects/entities/chicken/Rooster";
import Farmer from "../../objects/entities/farmer/Farmer";
import type { FarmerAnimation } from "../../objects/entities/farmer/Farmer.types";
import { CropPlantInstances } from "../../objects/environmental/crops/CropPlants";
import type { CropPlantVariant } from "../../objects/environmental/crops/CropPlant.types";
import { RockInstances } from "../../objects/environmental/rock/Rock";
import { TreeInstances } from "../../objects/environmental/tree/Tree";
import { FlowersInstances } from "../../objects/environmental/flowers/Flowers";
import { HouseInstances } from "../../objects/primary/house/House";
import AccessPoint from "../../objects/primary/sensor/AccessPoint";
import { CorralWiring } from "../../scene/SystemConnectivity";
import type { HouseVariant } from "../../objects/primary/house/houseModel";
import { NestingBoxInstances } from "../../objects/primary/nesting-box/NestingBox";
import type { NestingBoxVariant } from "../../objects/primary/nesting-box/nestingBoxModel";
import { EnclosureInstances } from "../../objects/primary/enclosure/Enclosure";
import type { EnclosureVariant } from "../../objects/primary/enclosure/enclosureModel";
import CropCover from "../../objects/primary/crop-cover/CropCover";
import type { CropCoverAnimation } from "../../objects/primary/crop-cover/CropCover.types";
import SupplySystem from "../../scene/assemblies/SupplySystem";
import type { SupplyAnimation } from "../../objects/primary/supply-system/SupplySystem.types";
import type { SandboxSlot } from "../../ui/SandboxControls";
import { sandboxDimensions, sandboxGeometry, sandboxScale } from "../../scene/config/sandboxSizing";
import { geometryGroundHeight } from "../../shared/groundSupport";
import { vegetationAnimation } from "../../shared/vegetationMotion";
import type { RockVariant } from "../../objects/environmental/rock/rockModel";
import type { TreeVariant } from "../../objects/environmental/tree/treeModel";
import { mountSensorOnNearbyWall } from "../../scene/config/sensorPlacement";
import SensorInstances from "../../objects/primary/sensor/Sensor";
import { EnvironmentalPropInstances } from "../../objects/environmental/props/EnvironmentalProp";
import { ENVIRONMENTAL_PROP_TYPES, type EnvironmentalPropType } from "../../data/scenarioSchema";
import CorralShelter from "../../scene/assemblies/CorralShelter";

const sensorWall: SceneObject = { id: "lab-sensor-wall", object: "enclosure", variant: "wall" as const, position: [0, 0, 0], rotation: 0, size: 1, free: false };
const sensorWallScene = { id: "testing", name: "Wall mounting", tiles: 4, hour: 12, ground: "grass", objects: [sensorWall] } as const;

const grassLabCell = (x: number, z: number) => ({
   present: z === 0, vegetation: "tall-grass" as const, growth: (x + 2) as 0 | 1 | 2 | 3,
});
const grassLabType = (): GroundTileType => "grass";

// A three-cell-wide cross exercises interior, straight and corner path borders.
const terrainLabType = (x: number, z: number): GroundTileType => Math.abs(x) <= 1 || Math.abs(z) <= 1 ? "stone" : x < 0 ? "soil" : "grass";
// Selected paint textures alternate with automatic tiles to exercise both paths.
const paintedLabCell = (x: number, z: number) => x >= 0 ? { textureVariant: Math.abs(x + z) % 2 } : undefined;
const rippleLabCell = (x: number, z: number) => undulatingCell({ tiles: 7, undulation: { enabled: true, intensity: 0.35, seed: 1 } }, x, z);
const landscapeCell = (x: number) => x === -1 ? createModularTile("bank") : x === -2 ? createModularTile("water") : { height: 0 };
const landscapeType = (x: number): GroundTileType => x === 1 ? "stone" : "grass";
const landscapeScene = { id: "testing" as const, name: "Landscape lab", hour: 12, ground: "grass" as const, tiles: 5, objects: [],
   terrainCells: Object.fromEntries(Array.from({ length: 25 }, (_, i) => {
      const x = i % 5 - 2, z = Math.floor(i / 5) - 2;
      return [`${x},${z}`, { ...landscapeCell(x), type: landscapeType(x), perimeterRocks: x === 2 && Math.abs(z) < 2 ? false : undefined }];
   })) };
const landscapeLamps = [0.75, 2.25].map((x, i) => ({ id: `lab-lantern-${i}`, position: [x, 0.69, 2.25] as [number, number, number] }));

const loadingLabHouse = new LoadingGroup();
loadingLabHouse.add(new LoadingMesh(HOUSE_MODELS["white-slate"].geometry, HOUSE_MODELS["white-slate"].material));
const loadingLabPoints = surfacePoints(loadingLabHouse, 1200);
function LoadingPointLab() {
   const scene = useThree(state => state.scene);
   useEffect(() => {
      const previous = scene.background;
      // eslint-disable-next-line react-hooks/immutability -- This isolated fixture needs contrast behind unlit points.
      scene.background = new Color("#232323");
      return () => { scene.background = previous; };
   }, [scene]);
   return <LoadingPoints positions={loadingLabPoints} color="#f4f7ff" size={2.5} />;
}
// Exercise the production assembly against raised exterior terrain and a lower pen floor.
const corralGroundLabScene: Scenario = {
   id: "testing", name: "Corral ground alignment", tiles: 8, hour: 12, ground: "grass", relief: "flat", terrainStyle: "illustrated",
   undulation: { enabled: true, intensity: .8, seed: 1 },
   penLitter: { straw: .45, feathers: .18 },
   terrainCells: Object.fromEntries(Array.from({ length: 64 }, (_, i) => {
      const x = i % 8 - 4, z = Math.floor(i / 8) - 4;
      const pen = x >= -2 && x <= 1 && z >= -2 && z <= 1;
      return [`${x},${z}`, { type: pen ? "straw" : "grass", height: pen || z >= 2 ? -.35 : .2 }];
   })),
   objects: [
      ...[-2.25, .75].flatMap((x, i) => [
         { id: `lab-ground-front-${i}`, object: "enclosure" as const, variant: "fence" as const, position: [x, 0, 2.25] as [number, number, number], rotation: 0 as const, size: 1, free: true },
         { id: `lab-ground-back-${i}`, object: "enclosure" as const, variant: "wall" as const, position: [x, 0, -3.75] as [number, number, number], rotation: 0 as const, size: 1, free: true },
      ]),
      ...[-2.25, .75].flatMap((z, i) => [
         { id: `lab-ground-left-${i}`, object: "enclosure" as const, variant: i ? "wall-fan" as const : "wall" as const, position: [-3.75, 0, z] as [number, number, number], rotation: 90 as const, size: 1, free: true },
         { id: `lab-ground-right-${i}`, object: "enclosure" as const, variant: i ? "double-gate" as const : "fence" as const, position: [2.25, 0, z] as [number, number, number], rotation: 90 as const, size: 1, free: true },
      ]),
   ],
};

const corralGroundLayouts = corralLayouts(corralGroundLabScene, corralGroundLabScene.objects);
const corralGroundSurface = corralGroundScene(corralGroundLabScene, corralGroundLayouts);
const corralGroundMembers = new Set(corralGroundLayouts.flatMap(c => c.members));
const corralGroundRooms = new Map(corralGroundLayouts.flatMap(c => c.members.map(id => [id, c.id] as const)));
const corralGroundObjects = corralGroundLabScene.objects.map(o => ({ ...o, position: [o.position[0], corralGroundLayouts.find(c => c.members.includes(o.id))?.floorY ?? 0, o.position[2]] as [number, number, number] }));
function CorralGroundLab() {
   const cellAt = (x: number, z: number) => {
      const key = `${x},${z}`, cell = corralGroundSurface.terrainCells?.[key];
      return cell?.type === "straw" ? { ...cell, height: cell.height! - .05, surface: cell.surface!.map(y => y - .05) } : cell;
   };
   return <>
      <ModularTerrain tiles={8} cellAt={cellAt} heightAt={(x, z) => cellAt(x, z)?.height ?? 0} tileType={(x, z) => cellAt(x, z)?.type ?? "grass"} stones={0} />
      <EditorModels objects={corralGroundObjects} corralMembers={corralGroundMembers} corralRooms={corralGroundRooms} />
      <ObjectAppearance group="enclosure">{corralGroundLayouts.map(c => <CorralShelter key={c.id} layout={{ ...c, eave: (c.floorY ?? 0) + 2.65 }} previewInside />)}</ObjectAppearance>
      <PenLitter scene={corralGroundSurface} />
   </>;
}

const wiredFacade: SceneObject[] = [-3, 0, 3].map(x => ({
   id: `lab-wired-bay-${x}`, object: "enclosure", variant: x === 0 ? "wall-fan" : "wall-window",
   position: [x, 0, 0], rotation: 0, size: 1, free: true,
}));
const wiredCorral = {
   id: "lab-wired-corral", x: 0, z: 3, width: 9, depth: 6, eave: 2.65,
   members: wiredFacade.map(object => object.id), windows: [wiredFacade[0].id, wiredFacade[2].id],
   windowSides: [[wiredFacade[0].id, -1], [wiredFacade[2].id, -1]] as [string, number][],
   control: [0, .6, 6] as [number, number, number],
};
const labWiring = corralWiringLayout(wiredCorral, wiredFacade)!;

const LabModel = forwardRef<Group, { slot: SandboxSlot; terrain?: LabModelDefinition["terrain"]; raining?: boolean }>(function LabModel({ slot, terrain, raining = false }, ref) {
   const diamond = useMemo(() => terrain === "diamond" ? diamondGeometry() : undefined, [terrain]);
   const debug = useCanvasDebug();
   const scale = sandboxScale(slot);
   const y = useMemo(() => {
      const geometry = sandboxGeometry(slot);
      return (geometry ? geometryGroundHeight(geometry, 0, 0, scale, "flat", 1) : 0) + sandboxDimensions(slot).groundOffset * slot.size;
   }, [slot, scale]);
   const placements = [{ id: "lab-model", position: [0, y + (slot.object === "sensor-camera" ? 1.8 : 0), 0] as [number, number, number], scale, fanSpeed: slot.animation, sensorWind: slot.animation, cameraMotion: slot.cameraMotion, cameraScan: slot.cameraScan, cameraScanColor: slot.cameraScanColor, cameraScanAngle: slot.cameraScanAngle, cameraScanThickness: slot.cameraScanThickness, sensorLedMode: slot.sensorLedMode, sensorWindLines: slot.sensorWindLines, fanLightOpacity: slot.fanLightOpacity, fanDustAmount: slot.fanDustAmount, animation: vegetationAnimation(slot.animation), windIntensity: slot.windIntensity }];
   const { object, variant, animation } = slot;
   if (debug && object !== "none" && !debugObjectEnabled(debug, object as SceneObject["object"], object === "enclosure" ? `enclosure:${variant ?? "wall"}` : object)) return <group ref={ref} />;

   return (
      <group ref={ref}>
         {diamond && <mesh geometry={diamond} position={[0, 1.6, 0]} scale={1.6}>
            {diamondColors.map((color, i) => <meshStandardMaterial key={i} attach={`material-${i}`} color={color}
               flatShading roughness={.38} emissive={color} emissiveIntensity={.25} />)}
         </mesh>}
         {terrain === "workshop" && <group scale={.44} position-y={.05}><Workshop /></group>}
         {terrain === "city" && <group scale={.44} position-y={.05}><CityPreview /></group>}
         {terrain === "fuji-fountain" && <StoneFountain />}
         {terrain === "fuji-lake" && <group scale={.76} position-y={.11}><FujiLakeside studio /></group>}
         {terrain === "fuji-trail" && <group scale={.3} position={[0,.05,1.5]}><FujiLandscape studio detailed /></group>}
         {terrain === "fuji" && <group scale={.3} position={[0,.05,1.5]}><FujiLandscape studio /></group>}
         {terrain === "brain" && <BrainLabMesh />}
         {terrain === "portrait" && <PortraitLabMesh />}
         {(terrain === "phone" || terrain === "phone-tablet") && <><PhoneStudio /><group position={[0, 2.05, 0]} scale={.5}><PhoneModel width={terrain === "phone-tablet" ? 7.68 : 3.9} height={8.2} /></group></>}
         {terrain === "sky-sun" && <group position={[0, 1.7, 0]}><CelestialBody kind="sun" /></group>}
         {terrain === "sky-moon" && <group position={[0, 1.7, 0]}><CelestialBody kind="moon" /></group>}
         {terrain === "corral-ground" && <CorralGroundLab />}
         {terrain === "access-point" && <AccessPoint />}
         {terrain === "corral-wiring" && <>
            <EditorModels objects={wiredFacade} corralMembers={new Set(wiredCorral.members)} corralWindows={labWiring.windows}
               poweredWindows={labWiring.windows} raining={String(animation) === "corral-close"} />
            <CorralWiring layout={labWiring} corral={wiredCorral} objects={wiredFacade} />
         </>}
         {(terrain === "corral-roof" || terrain === "corral-inside" || terrain === "corral-rain") && <ObjectAppearance group="enclosure">
            <CorralShelter layout={{ id: "lab-corral", x: 0, z: 0, width: 9, depth: 6, eave: 2.65, members: [], control: [0, .6, 0] }} previewInside={terrain !== "corral-roof"} />
            <EnclosureInstances variant="wall-fan" sheltered placements={[{ id: "lab-corral-fan", position: [0, 0, -3] }]} />
            <EnclosureInstances variant="wall-window" sheltered raining={String(animation) === "corral-close" || (String(animation) !== "corral-open" && (raining || terrain === "corral-rain"))} placements={[-3, 3].map(x => ({ id: `lab-back-${x}`, position: [x, 0, -3] as [number, number, number] }))} />
            <EnclosureInstances variant="fence" sheltered cutaway={terrain !== "corral-roof"} corralWindows={new Set(["lab-front--3", "lab-front-3"])} placements={[-3, 3].map(x => ({ id: `lab-front-${x}`, position: [x, 0, 3] as [number, number, number] }))} />
            <EnclosureInstances variant="wall" sheltered placements={[-1.5, 1.5].map(z => ({ id: `lab-left-${z}`, position: [-4.5, 0, z] as [number, number, number], rotationY: Math.PI / 2 }))} />
            <EnclosureInstances variant="fence" sheltered cutaway={terrain !== "corral-roof"} placements={[{ id: "lab-corral-side", position: [4.5, 0, -1.5], rotationY: Math.PI / 2 }]} />
            <EnclosureInstances variant="double-gate" sheltered placements={[{ id: "lab-corral-gate", position: [0, 0, 3] }, { id: "lab-side-gate", position: [4.5, 0, 1.5], rotationY: Math.PI / 2 }]} />
         </ObjectAppearance>}
         {terrain === "camera-scan" && <>
            <Terrain tiles={4} tileType={() => "dirt"} relief="flat" gap={0} stones={0} />
            <ObjectAppearance group="enclosure"><EnclosureInstances variant="wall" placements={[{ id: "camera-lab-wall", position: [0, 0, -1.9] }]} /></ObjectAppearance>
            <mesh position={[.2, .55, .8]} castShadow receiveShadow>
               <boxGeometry args={[1.3, 1.1, 1.1]} /><meshStandardMaterial color="#a57437" roughness={.9} />
            </mesh>
            <ObjectAppearance group="sensor-camera"><SensorInstances type="sensor-camera" placements={[-1.2, -.4, .4, 1.2].map((x, index) => ({
               ...placements[0], id: `camera-scan-${index}`, position: [x, index === 0 || index === 3 ? 1.35 : 1.6, -1.8], rotationY: -Math.PI / 2,
               cameraMotion: slot.cameraMotion ?? index === 0,
            }))} /></ObjectAppearance>
         </>}
         {terrain === "sensor-wall" && <>
            <ObjectAppearance group="enclosure"><EnclosureInstances variant="wall" placements={[{ id: sensorWall.id }]} /></ObjectAppearance>
            <ObjectAppearance group="sensor-01"><SensorInstances type="sensor-01" placements={(() => {
               const sensor = mountSensorOnNearbyWall({ ...sensorWallScene, objects: [sensorWall] }, { id: "lab-mounted-sensor", object: "sensor-01", position: [0, 0, 0.4], rotation: 0, size: slot.size, free: true });
               return [{ id: sensor.id, position: sensor.position, rotationY: sensor.rotation * Math.PI / 180, scale: sensor.size, sensorLedMode: slot.sensorLedMode }];
            })()} /></ObjectAppearance>
         </>}
         {terrain === "loading" && <LoadingPointLab />}
         {(terrain === "hologram" || terrain === "hologram-departure") && <LoadingHologramModel progress={terrain === "hologram-departure" ? 100 : 75} finishing={terrain === "hologram-departure"} exitPreview={terrain === "hologram-departure" ? 0.16 : undefined} color="#a855f7" secondaryColor="#15b981" />}
         {terrain === "grass" && <Terrain tiles={4} cellAt={grassLabCell} tileType={grassLabType} stones={0} />}
         {terrain === "optimization" && <OptimizationGhost color="#a855f7" object={{
            id: "lab-transition-house", object: "house", variant: "brick-terracotta", position: [0, 0, 0], rotation: 0, size: 1, free: false,
         }} />}
         {terrain === "landscape" && <>
            <ModularTerrain tiles={5} cellAt={landscapeCell} tileType={landscapeType} stones={0} />
            <TerrainStoneBorder scene={landscapeScene} />
            {(!debug || debugObjectEnabled(debug, "enclosure", "enclosure:metal-fence")) && <ObjectAppearance group="enclosure"><EnclosureInstances variant="metal-fence" placements={[{ id: "lab-lamp-fence", position: [1.5, 0, 2.25] }]} /></ObjectAppearance>}
            <PathLantern placements={landscapeLamps} />
            <PathLanternLights scene={landscapeScene} placements={landscapeLamps} hour={12} />
         </>}
         {terrain === "rain-puddles" && <Puddles
            scene={{ id: "testing", name: "Rain puddle lab", hour: 12, ground: "grass", tiles: 4, objects: [] }}
            puddles={[{ x: -1.2, z: 0, radius: 0.7 }, { x: 0.7, z: 0.4, radius: 0.9 }, { x: 1.5, z: -1, radius: 0.35 }]} />}
         {terrain === "pen-litter" && <>
            <Terrain tiles={4} tileType={() => "straw"} stones={0} />
            <PenLitter scene={{ id: "testing", name: "Litter lab", hour: 12, ground: "straw", tiles: 4, objects: [], penLitter: { straw: 0.65, feathers: 0.8 } }} />
         </>}
         {terrain === "undulating" && <ModularTerrain tiles={7} cellAt={rippleLabCell} tileType={terrainLabType} stones={0} gap={0} />}
         {terrain === "straw-tiles" && <Terrain tiles={7} cellAt={paintedLabCell} tileType={() => "straw"} stones={0} />}
         {terrain === "straw-modular" && <ModularTerrain tiles={7} cellAt={paintedLabCell} tileType={() => "straw"} stones={0} />}
         {terrain === "tiles" && <Terrain tiles={7} cellAt={paintedLabCell} tileType={terrainLabType} stones={0} />}
         {terrain === "modular" && <ModularTerrain tiles={7} cellAt={paintedLabCell} tileType={terrainLabType} stones={0} />}
         {object === "enclosure" && <ObjectAppearance group="enclosure"><EnclosureInstances variant={variant as EnclosureVariant} placements={placements} /></ObjectAppearance>}
         {object === "path-lantern" && <>
            <ObjectAppearance group="path-lantern"><PathLantern placements={placements} /></ObjectAppearance>
            <PathLanternLights placements={placements} hour={12} />
         </>}
         {object === "rock" && <ObjectAppearance group={objectTextureGroup(object, variant)}><RockInstances variant={variant as RockVariant} placements={placements} /></ObjectAppearance>}
         {object === "tree" && <ObjectAppearance group="tree"><TreeInstances variant={variant as TreeVariant} placements={placements} /></ObjectAppearance>}
         {object === "flowers" && <ObjectAppearance group="flowers"><FlowersInstances placements={placements} /></ObjectAppearance>}
         {object === "house" && <ObjectAppearance group="house"><HouseInstances variant={variant as HouseVariant} placements={placements} previewInside={terrain === "house-inside"} /></ObjectAppearance>}
         {object === "nesting-box" && <ObjectAppearance group="nesting-box"><NestingBoxInstances variant={variant as NestingBoxVariant} placements={placements} /></ObjectAppearance>}
         {(object === "round-leaf" || object === "long-leaf") && <ObjectAppearance group={object as "round-leaf" | "long-leaf"}><CropPlantInstances variant={object as CropPlantVariant} plants={placements} /></ObjectAppearance>}
         {terrain !== "sensor-wall" && terrain !== "camera-scan" && (object === "sensor-01" || object === "sensor-02" || object === "sensor-camera") && <ObjectAppearance group={object}>
            <SensorInstances type={object} placements={placements.map(placement => ({ ...placement, rotationY: -Math.PI / 2 }))} />
         </ObjectAppearance>}
         {ENVIRONMENTAL_PROP_TYPES.includes(object as EnvironmentalPropType) && (
            <ObjectAppearance group={object as EnvironmentalPropType}>
               <EnvironmentalPropInstances type={object as EnvironmentalPropType} variant={variant} placements={placements} />
            </ObjectAppearance>
         )}
         <group position={[0, y, 0]} scale={scale}>
            {object === "duck" && <ObjectAppearance group="duck"><Duck animation={(animation === "crow" ? "idle" : animation) as DuckAnimation} /></ObjectAppearance>}
            {object === "chicken" && variant !== "rooster" && <ObjectAppearance group="chicken"><Chicken scale={1} id="lab-hen" animation={(animation === "crow" ? "idle" : animation) as ChickenAnimation} variant={variant === "black" ? "black" : variant === "brown" ? "brown" : "white"} /></ObjectAppearance>}
            {object === "chicken" && variant === "rooster" && <ObjectAppearance group="chicken"><Rooster scale={1} id="lab-rooster" animation={animation as ChickenAnimation} /></ObjectAppearance>}
            {object === "farmer" && <ObjectAppearance group="farmer"><Farmer scale={1} id="lab-farmer" rotationY={-Math.PI / 2} animation={animation as FarmerAnimation} /></ObjectAppearance>}
            {object === "crop-cover" && <ObjectAppearance group="crop-cover"><CropCover id="lab-crop-cover" variant={variant === "garden" ? "garden" : "bed"} animation={animation as CropCoverAnimation} /></ObjectAppearance>}
            {object === "supply-system" && <ObjectAppearance group="supply-system"><SupplySystem id="lab-supply" variant={variant === "corn" ? "corn" : "water"} animation={animation as SupplyAnimation} tankLevel={slot.tankLevel} containerLevel={slot.containerLevel} /></ObjectAppearance>}
         </group>
      </group>
   );
});

export default LabModel;
