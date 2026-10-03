//* @type Component
//* @context Canvas
//* @utility Testing scene: grass grid ground, sunset lighting and the entities under test, to check renders.

import { useCallback, useState } from "react";
import CanvasViewport from "../core/CanvasViewport";
import TimeOfDayLighting from "../environment/lighting/TimeOfDayLighting";
import Chicken from "../objects/entities/chicken/Chicken";
import Terrain from "../scene/terrain/Terrain";
import { DEFAULT_TILE_GAP, GROUND_TILE_TYPES, type GroundTileType } from "../scene/terrain/terrain.types";
import SandboxControls, { type SandboxControlsState } from "../ui/SandboxControls";
import TestCube from "./TestCube";

export default function CanvasSandBox() {
   const [controls, setControls] = useState<SandboxControlsState>({ hour: 17, ground: "grass", relief: "ridges", tiles: 7, gap: DEFAULT_TILE_GAP, seed: 1, object: "chicken", animation: "walk" });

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
               {controls.object === "chicken" && <Chicken id="hen-test" animation={controls.animation} />}
               {controls.object === "cube" && <TestCube />}
            </CanvasViewport>
         </div>
         <SandboxControls value={controls} onChange={setControls} />
      </div>
   );
}
