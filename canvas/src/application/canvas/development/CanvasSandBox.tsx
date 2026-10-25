import { useCanvasDebug, debugObjectEnabled } from "./debug/debugOptions";
import ObjectAppearance from "../shared/ObjectAppearance";
import { mainGroundType } from "../scene/config/mainScene";
import MainEnclosure from "../scene/assemblies/MainEnclosure";
import { EnclosureInstances } from "../objects/primary/enclosure/Enclosure";
import { ENCLOSURE_VARIANTS } from "../objects/primary/enclosure/enclosureModel";
//* @type Component
//* @context Canvas
//* @utility Testing scene: grass grid ground, sunset lighting and the entities under test, to check renders.

import { useCallback, useState, useEffect } from "react";
import CanvasViewport from "../core/CanvasViewport";
import TimeOfDayLighting from "../environment/lighting/TimeOfDayLighting";
import PathLantern from "../objects/primary/path-lantern/PathLantern";
import PathLanternLights from "../environment/lighting/PathLanternLights";
import type { ChickenAnimation } from "../objects/entities/chicken/Chicken.types";
import Duck from "../objects/entities/duck/Duck";
import type { DuckAnimation } from "../objects/entities/duck/Duck.types";
import Chicken from "../objects/entities/chicken/Chicken";
import Rooster from "../objects/entities/chicken/Rooster";
import Farmer from "../objects/entities/farmer/Farmer";
import { type FarmerAnimation } from "../objects/entities/farmer/Farmer.types";
import Terrain from "../scene/terrain/Terrain";
import { GROUND_TILE_TYPES, type GroundTileType } from "../scene/terrain/terrain.types";
import SandboxControls, { type SandboxControlsState } from "../ui/SandboxControls";
import TestCube from "./TestCube";
import { CropPlantInstances } from "../objects/environmental/crops/CropPlants";
import type { CropPlantVariant } from "../objects/environmental/crops/CropPlant.types";
import SensorInstances from "../objects/primary/sensor/Sensor";
import { EnvironmentalPropInstances } from "../objects/environmental/props/EnvironmentalProp";
import { ENVIRONMENTAL_PROP_TYPES, type EnvironmentalPropType } from "../data/scenarioSchema";
import { createSandboxScenario } from "../scene/config/sandboxScenarios";
import { RockInstances } from "../objects/environmental/rock/Rock";
import { TreeInstances } from "../objects/environmental/tree/Tree";
import { FlowersInstances } from "../objects/environmental/flowers/Flowers";
import type { SandboxVariant } from "../scene/config/sandboxVariants";
import { HouseInstances } from "../objects/primary/house/House";
import { NestingBoxInstances } from "../objects/primary/nesting-box/NestingBox";
import { sandboxScale, sandboxDimensions, objectSize } from "../scene/config/sandboxSizing";
import { sandboxLayout } from "../scene/config/sandboxLayout";
import { Bounds } from "@react-three/drei";
import { vegetationAnimation } from "../shared/vegetationMotion";
import CropCover from "../objects/primary/crop-cover/CropCover";
import type { CropCoverAnimation } from "../objects/primary/crop-cover/CropCover.types";
import SupplySystem from "../scene/assemblies/SupplySystem";
import type { SupplyAnimation } from "../objects/primary/supply-system/SupplySystem.types";
import ScenarioEditor from "../ui/ScenarioEditor";
import { useEditorStore } from "@/zustand/editor/editor.store";
import EditorScene from "../scene/EditorScene";
import ModelTestLab from "./ModelTestLab";
import TestSettingsMenu from "./lab/TestSettingsMenu";
import { loadCanvasMode, saveCanvasMode } from "./lab/labCatalog";

export default function CanvasSandBox() {
   const debug = useCanvasDebug();
   // The saved mode wins over the Vite start flag and is applied before the first render, so the editor never flashes.
   const [initialMode] = useState(() => {
      const mode = loadCanvasMode();
      useEditorStore.getState().set({ editing: mode === "editor" });
      return mode;
   });
   const editing = useEditorStore((s) => s.editing);
   const mainScene = useEditorStore((s) => s.db.scenarios.find((p) => p.id === "main-3")!);
   const [labOpen, setLabOpen] = useState(initialMode !== "sandbox");
   const [loaded, setLoaded] = useState(false);
   useEffect(() => { void useEditorStore.getState().load().finally(() => setLoaded(true)); }, []);
   useEffect(() => { saveCanvasMode(editing ? "editor" : labOpen ? "lab" : "sandbox"); }, [editing, labOpen]);
   const [controls, setControls] = useState<SandboxControlsState>(() => createSandboxScenario("main"));

   const layout = sandboxLayout(controls);
   const slotPosition = (i: number): [number, number, number] => {
      const [x, y, z] = layout.positions[i];
      return [x, y + sandboxDimensions(controls.slots[i]).groundOffset * objectSize(controls.slots[i]), z];
   };

   const placementsFor = (object: "rock" | "tree" | "flowers" | "house" | "nesting-box" | "enclosure" | "path-lantern" | "sensor-01" | "sensor-02" | "sensor-camera", variant?: SandboxVariant) => controls.slots.flatMap((slot, i) =>
      (!debug || debugObjectEnabled(debug, object, object === "enclosure" ? `enclosure:${slot.variant ?? "wall"}` : object)) && slot.object === object && (variant === undefined || (slot.variant ?? (object === "house" ? "white-slate" : object === "nesting-box" ? "soil" : undefined)) === variant) ? [{ id: `${object}-test-${i}`, position: slotPosition(i), scale: sandboxScale(slot) * (controls.scene === "main" && slot.object === "house" ? 0.8 : 1), fanSpeed: slot.animation, sensorWind: slot.animation, cameraMotion: slot.cameraMotion, cameraScan: slot.cameraScan, cameraScanColor: slot.cameraScanColor, cameraScanAngle: slot.cameraScanAngle, cameraScanThickness: slot.cameraScanThickness, sensorLedMode: slot.sensorLedMode, sensorWindLines: slot.sensorWindLines, fanLightOpacity: slot.fanLightOpacity, fanDustAmount: slot.fanDustAmount, animation: vegetationAnimation(slot.animation), windIntensity: slot.windIntensity }] : []);

   const { ground, seed } = controls;
   const tileType = useCallback(
      (ix: number, iz: number): GroundTileType => {
         if (ground === "context") return mainGroundType(ix, iz);
         if (ground !== "random") return ground;
         const n = Math.sin(ix * 12.9898 + iz * 78.233 + seed * 37.719) * 43758.5453;
         return GROUND_TILE_TYPES[Math.floor((n - Math.floor(n)) * GROUND_TILE_TYPES.length)];
      },
      [ground, seed],
   );

   if (!loaded) return <div role="status" className="flex h-full items-center justify-center text-sm text-slate-300">Cargando escenario…</div>;
   if (editing) return <ScenarioEditor />;
   if (labOpen) return <ModelTestLab debugScene={mainScene} onSandbox={() => setLabOpen(false)} onEditor={() => useEditorStore.getState().set({ editing: true })} />;
   return (
      <div className="relative flex h-full w-full">
         <button className="absolute left-4 top-4 z-10 rounded bg-amber-400 px-4 py-2 text-sm font-semibold text-neutral-950" onClick={() => useEditorStore.getState().set({ editing: true })}>Editar escenario</button>
                  <button className="absolute left-44 top-4 z-10 rounded border border-neutral-500 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-100" onClick={() => setLabOpen(true)}>Pruebas de modelos</button>
                  <div className="relative h-full min-w-0 flex-1">
            <CanvasViewport loadingScene={controls.scene === "main" ? mainScene : undefined} debugScene={mainScene}>
               {controls.scene === "main" ? <EditorScene scene={mainScene} /> : <>
               <TimeOfDayLighting hour={controls.hour} />
               <Terrain tiles={layout.tiles} relief={controls.relief} tileType={tileType} seed={controls.seed} gap={controls.gap} stones={controls.stones} />
               <Bounds key={`${controls.scene ?? "preview"}-${controls.slots.map((slot) => slot.object).join("-")}`} fit margin={1.3}>
               {controls.scene === "main" && <MainEnclosure relief={controls.relief} seed={controls.seed} />}
               {ENCLOSURE_VARIANTS.map((variant) => <ObjectAppearance group="enclosure" key={variant}><EnclosureInstances key={variant} variant={variant} placements={placementsFor("enclosure", variant)} /></ObjectAppearance>)}
               <ObjectAppearance group="path-lantern"><PathLantern placements={placementsFor("path-lantern")} /></ObjectAppearance>
               <PathLanternLights placements={placementsFor("path-lantern")} hour={controls.hour} />
               <ObjectAppearance group="rock"><RockInstances variant="plain" placements={placementsFor("rock", "plain")} /></ObjectAppearance>
               <ObjectAppearance group="rock-moss"><RockInstances variant="moss" placements={placementsFor("rock", "moss")} /></ObjectAppearance>
               <ObjectAppearance group="tree"><TreeInstances variant="apple" placements={placementsFor("tree", "apple")} /></ObjectAppearance>
               <ObjectAppearance group="tree"><TreeInstances variant="peach" placements={placementsFor("tree", "peach")} /></ObjectAppearance>
               <ObjectAppearance group="flowers"><FlowersInstances placements={placementsFor("flowers")} /></ObjectAppearance>
               <ObjectAppearance group="house"><HouseInstances variant="white-slate" placements={placementsFor("house", "white-slate")} /></ObjectAppearance>
               <ObjectAppearance group="house"><HouseInstances variant="brick-terracotta" placements={placementsFor("house", "brick-terracotta")} /></ObjectAppearance>
               <ObjectAppearance group="nesting-box"><NestingBoxInstances variant="soil" placements={placementsFor("nesting-box", "soil")} /></ObjectAppearance>
               <ObjectAppearance group="nesting-box"><NestingBoxInstances variant="straw" placements={placementsFor("nesting-box", "straw")} /></ObjectAppearance>
               <ObjectAppearance group="nesting-box"><NestingBoxInstances variant="eggs" placements={placementsFor("nesting-box", "eggs")} /></ObjectAppearance>
               {(["sensor-01", "sensor-02", "sensor-camera"] as const).map(type => <ObjectAppearance group={type} key={type}>
                  <SensorInstances type={type} placements={placementsFor(type)} />
               </ObjectAppearance>)}
               {ENVIRONMENTAL_PROP_TYPES.map((type) => (
                  <ObjectAppearance group={type} key={type}>
                     <EnvironmentalPropInstances type={type} variant={type === "tools" ? "tools-01" : undefined} placements={controls.slots.flatMap((slot, i) =>
                        slot.object === type && slot.variant !== "tools-02" ? [{ id: `${type}-test-${i}`, position: slotPosition(i), scale: sandboxScale(slot), fanSpeed: slot.animation, fanLightOpacity: slot.fanLightOpacity, fanDustAmount: slot.fanDustAmount }] : [])} />
                     {type === "tools" && (
                        <EnvironmentalPropInstances type="tools" variant="tools-02" placements={controls.slots.flatMap((slot, i) =>
                           slot.object === "tools" && slot.variant === "tools-02" ? [{ id: `tools-02-test-${i}`, position: slotPosition(i), scale: sandboxScale(slot), fanSpeed: slot.animation, fanLightOpacity: slot.fanLightOpacity, fanDustAmount: slot.fanDustAmount }] : [])} />
                     )}
                  </ObjectAppearance>
               ))}
               {(["round-leaf", "long-leaf"] as CropPlantVariant[]).map((variant) => (
                  <ObjectAppearance group={variant} key={variant}><CropPlantInstances key={variant} variant={variant} plants={controls.slots.flatMap((slot, i) =>
                     slot.object === variant ? [{ id: `${variant}-test-${i}`, position: slotPosition(i), scale: sandboxScale(slot), fanSpeed: slot.animation, fanLightOpacity: slot.fanLightOpacity, fanDustAmount: slot.fanDustAmount, animation: vegetationAnimation(slot.animation), windIntensity: slot.windIntensity }] : [])} /></ObjectAppearance>
               ))}
               {controls.slots.map(({ object, variant, animation }, i) => (
                  <group key={i} position={slotPosition(i)} scale={sandboxScale(controls.slots[i])}>
                     {object === "duck" && <ObjectAppearance group="duck"><Duck animation={(animation === "crow" ? "idle" : animation) as DuckAnimation} /></ObjectAppearance>}
                     {object === "chicken" && variant !== "rooster" && <ObjectAppearance group="chicken"><Chicken scale={1} id={`hen-test-${i}`} animation={(animation === "crow" ? "idle" : animation) as ChickenAnimation} variant={variant === "white" ? "white" : "brown"} /></ObjectAppearance>}
                     {object === "chicken" && variant === "rooster" && <ObjectAppearance group="chicken"><Rooster scale={1} id={`rooster-test-${i}`} animation={animation as ChickenAnimation} /></ObjectAppearance>}
                     {object === "farmer" && <ObjectAppearance group="farmer"><Farmer scale={1} id={`farmer-test-${i}`} animation={animation as FarmerAnimation} /></ObjectAppearance>}
                     {object === "cube" && <ObjectAppearance group="cube"><TestCube /></ObjectAppearance>}
                     {object === "crop-cover" && <ObjectAppearance group="crop-cover"><CropCover id={`crop-cover-test-${i}`} variant={variant === "garden" ? "garden" : "bed"} animation={animation as CropCoverAnimation} rollerLift={controls.slots[i].rollerLift} edgeLift={controls.slots[i].edgeLift} /></ObjectAppearance>}
                     {object === "supply-system" && <ObjectAppearance group="supply-system"><SupplySystem id={`supply-test-${i}`} variant={variant === "corn" ? "corn" : "water"}
                        animation={animation as SupplyAnimation} tankLevel={controls.slots[i].tankLevel} containerLevel={controls.slots[i].containerLevel} /></ObjectAppearance>}
                  </group>
               ))}
               </Bounds>
               </>}
            </CanvasViewport>
            <TestSettingsMenu />
         </div>
         {controls.scene === "main" ? <aside className="h-full w-90 shrink-0 space-y-4 border-l border-neutral-800 bg-neutral-900 p-4 text-neutral-100">
            <h1 className="font-semibold">{mainScene.name}</h1>
            <p className="text-sm text-neutral-400">Vista del escenario guardado en el proyecto. Usa «Editar escenario» para armar cualquiera de los escenarios.</p>
            <button className="rounded border border-neutral-600 px-3 py-2 text-sm" onClick={() => setControls(createSandboxScenario("orchard"))}>Pruebas de objetos y animaciones</button>
         </aside> : <SandboxControls value={controls} onChange={setControls} />}
      </div>
   );
}

