//* @type Component
//* @context Canvas
//* @utility Testing scene: grass grid ground, sunset lighting and the entities under test, to check renders.

import { useCallback, useState } from "react";
import CanvasViewport from "../core/CanvasViewport";
import TimeOfDayLighting from "../environment/lighting/TimeOfDayLighting";
import Chicken from "../objects/entities/chicken/Chicken";
import Rooster from "../objects/entities/chicken/Rooster";
import Farmer from "../objects/entities/farmer/Farmer";
import Terrain from "../scene/terrain/Terrain";
import { DEFAULT_TILE_GAP, TILE_SIZE, GROUND_TILE_TYPES, type GroundTileType } from "../scene/terrain/terrain.types";
import SandboxControls, { type SandboxControlsState } from "../ui/SandboxControls";
import TestCube from "./TestCube";

export default function CanvasSandBox() {
   const [controls, setControls] = useState<SandboxControlsState>({ hour: 17, ground: "grass", relief: "ridges", tiles: 7, gap: DEFAULT_TILE_GAP, seed: 1, slots: [{ object: "chicken", animation: "walk" }], activeSlot: 0 });

   const { ground, seed } = controls;
   const tileType = useCallback(
      (ix: number, iz: number): GroundTileType => {
         if (ground !== "random") return ground;
         const n = Math.sin(ix * 12.9898 + iz * 78.233 + seed * 37.719) * 43758.5453;
         return GROUND_TILE_TYPES[Math.floor((n - Math.floor(n)) * GROUND_TILE_TYPES.length)];
      },
      [ground, seed],
   );

   return (
      <div className="flex h-full w-full">
         <div className="h-full min-w-0 flex-1">
            <CanvasViewport>
               <TimeOfDayLighting hour={controls.hour} />
               <Terrain tiles={controls.tiles} relief={controls.relief} tileType={tileType} seed={controls.seed} gap={controls.gap} />
               {controls.slots.map(({ object, animation }, i) => (
                  <group key={i} position={[i * TILE_SIZE * 1.5, 0, 0]}>
                     {object === "chicken" && <Chicken id={`hen-test-${i}`} animation={animation === "crow" ? "idle" : animation} variant="brown" />}
                     {object === "chicken-white" && <Chicken id={`hen-test-${i}`} animation={animation === "crow" ? "idle" : animation} variant="white" />}
                     {object === "rooster" && <Rooster id={`rooster-test-${i}`} animation={animation} />}
                     {object === "farmer" && <Farmer id={`farmer-test-${i}`} />}
                     {object === "cube" && <TestCube />}
                  </group>
               ))}
            </CanvasViewport>
         </div>
         <SandboxControls value={controls} onChange={setControls} />
      </div>
   );
}
