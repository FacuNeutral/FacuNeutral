//* @type Component
//* @context Canvas
//* @utility Textured GLB hen rigged in code (body, head, wings, feet) and driven by the shared bird animation cycles. Local origin between the feet on the ground, facing +X, Y up; one meter tall at scale 1.

import { useEffect, useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import { henModelUrl } from "../../../assets/manifest";
import { createHenRig } from "./henRig";
import useHenAnimation from "./useHenAnimation";
import ChickenDust from "./ChickenDust";
import { Zzz } from "./ChickenStatusEffects";
import type { ChickenProps } from "./Chicken.types";

export default function Chicken({
   id = "chicken",
   animation = "idle",
   position = [0, 0, 0],
   rotationY = 0,
   scale = 0.45,
   onSelect,
}: ChickenProps) {
   const { scene } = useGLTF(henModelUrl);
   const rig = useMemo(() => createHenRig(scene), [scene]);
   useEffect(() => () => rig.dispose(), [rig]);
   useHenAnimation(rig, animation);

   return (
      <group
         name="chicken"
         position={position}
         rotation={[0, rotationY, 0]}
         scale={scale}
         onClick={
            onSelect
               ? (event) => {
                    event.stopPropagation();
                    onSelect(id);
                 }
               : undefined
         }
      >
         {/* The GLB faces +Z; the chicken contract faces +X. */}
         <primitive object={rig.model} rotation={[0, Math.PI / 2, 0]} dispose={null} />
         {animation === "sleep" && <Zzz />}
         {animation === "flap" && <ChickenDust />}
      </group>
   );
}
