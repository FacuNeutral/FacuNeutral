//* @type Component
//* @context Canvas
//* @utility Textured GLB rooster rigged in code (body, head, wings, feet) and driven by the shared bird animation cycles, including crow. Local origin between the feet on the ground, facing +X, Y up; one meter tall at scale 1.

import { useEffect, useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import { roosterModelUrl } from "../../../assets/manifest";
import { ROOSTER_SPEC, createHenRig } from "./henRig";
import useHenAnimation from "./useHenAnimation";
import ChickenDust from "./ChickenDust";
import { Crow, Zzz } from "./ChickenStatusEffects";
import type { ChickenProps } from "./Chicken.types";
import { ENTITY_GROWTH } from "../entityScale";
import { useBirdHop } from "../../../shared/useBirdHop";

export const ROOSTER_SCALE = 1.1;

export default function Rooster({
   id = "rooster",
   animation = "idle",
   motion,
   position = [0, 0, 0],
   rotationY = 0,
   scale = 0.5 * ENTITY_GROWTH,
   onSelect,
}: Omit<ChickenProps, "variant">) {
   const { scene } = useGLTF(roosterModelUrl);
   const rig = useMemo(() => createHenRig(scene, ROOSTER_SPEC), [scene]);
   useEffect(() => () => rig.dispose(), [rig]);
   useHenAnimation(rig, animation, ROOSTER_SPEC, motion);
   const hop = useBirdHop(rig, motion);

   return (
      <group
         name="rooster"
         position={position}
         rotation={[0, rotationY, 0]}
         scale={scale * ROOSTER_SCALE}
         onPointerDown={(event) => { if (event.button === 0) hop(event.point, event.timeStamp); }}
         onClick={(event) => { if (onSelect) { event.stopPropagation(); onSelect(id); } }}
      >
         {/* The GLB faces +Z; the chicken contract faces +X. */}
         <primitive object={rig.model} rotation={[0, Math.PI / 2, 0]} dispose={null} />
         {animation === "sleep" && <Zzz />}
         {animation === "crow" && <Crow />}
         {animation === "flap" && <ChickenDust />}
      </group>
   );
}
