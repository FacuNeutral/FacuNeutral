import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import Farmer from "@/iagro/use-cases/canvas/objects/entities/farmer/Farmer";
import Chicken from "@/iagro/use-cases/canvas/objects/entities/chicken/Chicken";
import Duck from "@/iagro/use-cases/canvas/objects/entities/duck/Duck";
import Rooster from "@/iagro/use-cases/canvas/objects/entities/chicken/Rooster";
import CornSack from "@/iagro/use-cases/canvas/objects/entities/farmer/CornSack";
import { FlowersInstances } from "@/iagro/use-cases/canvas/objects/environmental/flowers/Flowers";
import WindParticles from "@/iagro/use-cases/canvas/environment/particles/WindParticles";
import SceneEffects from "@/iagro/use-cases/canvas/environment/effects/SceneEffects";
import { useQuickRenderSettings } from "@/iagro/use-cases/canvas/state/quickRenderSettings";
import ModularTerrain from "@/iagro/use-cases/canvas/scene/terrain/ModularTerrain";
import TerrainVegetation from "@/iagro/use-cases/canvas/scene/terrain/TerrainVegetation";
import type { VegetationPlacement } from "@/iagro/use-cases/canvas/scene/terrain/vegetationPlacements";
import { createModularTile } from "@/iagro/use-cases/canvas/scene/terrain/modularTilePresets";

const bank = createModularTile("bank", 90);
const water = createModularTile("water");
const grass = createModularTile("tall-grass", 0, 1);
const shortGrass = createModularTile("tall-grass", 0, 0);
function cellAt(x: number, z: number) {
   if (z < -1) return water;
   if (z === -1) return bank;
   if (z === 0) return grass;
   if (z <= 3) return Math.abs(x) === 1 ? grass : shortGrass;
}
const tileType = () => "grass" as const;
const includeCell = (x: number, z: number) => Math.abs(x) <= 2 && z >= -4;

function wildflowers(type: "flower-spikes" | "poppies", x: number, z: number): VegetationPlacement[] {
   return [[0, 0, .78], [-.16, .14, .55], [.12, .21, .64]].map(([dx, dz, scale], i) => ({
      type, stage: 0, position: [x + dx, 0, z + dz], rotationY: i * 2.4, scale,
   }));
}
const meadow = [
   ...wildflowers("flower-spikes", -.81, -2.22),
   ...wildflowers("poppies", .9, -2.45),
   ...wildflowers("flower-spikes", .74, -1.16),
   ...wildflowers("poppies", -1.05, -.53),
   ...wildflowers("flower-spikes", -1.04, 1.07),
   ...wildflowers("poppies", .51, 1.77),
];

const flowers = [[-1.1, .5], [-.95, .7], [1.08, -.5], [.9, -.7], [.7, 1.65], [-1.25, -.75], [-1.04, -.8], [-.8, 1.8]]
   .map(([x, z], i) => ({
      id: "flower-" + i, position: [x, 0, z] as [number, number, number], rotationY: i * 2,
      scale: .14 + i % 3 * .058, animation: "strong-wind" as const,
   }));

function RiverDuck() {
   const duck = useRef<Group>(null);
   useFrame(({ clock }) => {
      const time = clock.elapsedTime;
      duck.current.position.set(.73 + .09 * Math.sin(time * .7), -.32 + .014 * Math.sin(time * 2.2), -4.36);
      duck.current.rotation.set(.04 * Math.cos(time * 2.2), -1.12 + .12 * Math.sin(time * .9), 0);
   });
   return <group ref={duck}><Duck animation="idle" scale={.59} /></group>;
}

export default function FarmPreview({ binary }: { binary: boolean }) {
   const effects = useQuickRenderSettings(state => state.effectsMode === "full");
   return <>
      <group rotation-y={.09} position={[-.44, 0, -2.4]}>
         <ModularTerrain tiles={11} includeCell={includeCell} cellAt={cellAt} tileType={tileType}
            relief="flat" gap={0} stones={.1} waterPalette="original" />
      </group>
      <group position={[-.84, .29, .16]} scale={2.5} rotation-y={.96}>
         <CornSack />
      </group>
      <RiverDuck />
      <TerrainVegetation prebuiltPlacements={meadow} tiles={11} tileType={tileType} />
      <FlowersInstances placements={flowers} />
      <Farmer animation="tablet" position={[.14, 0, -.93]} rotationY={-1.86} scale={1.12} />
      <Chicken position={[-.86, 0, -1.13]} animation="idle" rotationY={-.7} scale={.58} />
      <Rooster position={[.78, 0, .42]} animation="idle" rotationY={-2.55} scale={.69} />
      <Chicken position={[-.45, 0, 1.42]} variant="brown" animation="peck" rotationY={-.3} scale={.63} />
      <WindParticles tiles={5} hour={7} amount={1} wind={.85} spin={.75} />
      {effects && !binary && <SceneEffects intensity={.45} hour={7} wind={.85} grain={.08} smoothing={.25} />}
   </>;
}
