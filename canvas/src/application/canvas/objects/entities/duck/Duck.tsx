import { useEffect, useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import { duckModelUrl } from "../../../assets/manifest";
import { createDuckRig } from "./duckRig";
import useDuckAnimation from "./useDuckAnimation";
import type { DuckProps } from "./Duck.types";
import { Zzz } from "../chicken/ChickenStatusEffects";
import ChickenDust from "../chicken/ChickenDust";
import { useSurface } from "../../../shared/surface";
import { useBirdHop } from "../../../shared/useBirdHop";

/** Independently articulated GLB with its original materials and a grounded, one-meter rest pose. */
export default function Duck({ animation = "idle", motion, surface, onClick, onPointerDown, ...props }: DuckProps) {
   const { scene } = useGLTF(duckModelUrl);
   const rig = useMemo(() => createDuckRig(scene), [scene]);
   useEffect(() => () => rig.dispose(), [rig]);
   useSurface(rig.model, surface);
   useDuckAnimation(rig, animation, motion);
   const hop = useBirdHop(rig, motion);
   return <group name="duck" {...props}
      onPointerDown={event => {
         if (event.button === 0) hop(event.point, event.timeStamp);
         if (typeof onPointerDown === "function") onPointerDown(event);
      }}
      onClick={event => { if (typeof onClick === "function") onClick(event); }}>
      <primitive object={rig.model} dispose={null} />
      {animation === "sleep" && <Zzz />}
      {animation === "flap" && <ChickenDust />}
   </group>;
}
