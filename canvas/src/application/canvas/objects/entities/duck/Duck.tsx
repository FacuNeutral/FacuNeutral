import { useEffect, useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import { duckModelUrl } from "../../../assets/manifest";
import { createDuckRig } from "./duckRig";
import useDuckAnimation from "./useDuckAnimation";
import type { DuckProps } from "./Duck.types";
import { Zzz } from "../chicken/ChickenStatusEffects";
import ChickenDust from "../chicken/ChickenDust";
import { useSurface } from "../../../shared/surface";

/** Independently articulated GLB with its original materials and a grounded, one-meter rest pose. */
export default function Duck({ animation = "idle", surface, ...props }: DuckProps) {
   const { scene } = useGLTF(duckModelUrl);
   const rig = useMemo(() => createDuckRig(scene), [scene]);
   useEffect(() => () => rig.dispose(), [rig]);
   useSurface(rig.model, surface);
   useDuckAnimation(rig, animation);
   return <group name="duck" {...props}>
      <primitive object={rig.model} dispose={null} />
      {animation === "sleep" && <Zzz />}
      {animation === "flap" && <ChickenDust />}
   </group>;
}
