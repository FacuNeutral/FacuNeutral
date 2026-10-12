//* @type Component
//* @context Canvas
//* @utility Female farmer loaded from a skinned GLB. Local origin between the feet, facing +X, Y up.

import { useEffect, useMemo, useRef } from "react";
import { useAnimations, useGLTF } from "@react-three/drei";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { Mesh, type Group } from "three";
import { farmerModelUrl } from "../../../assets/manifest";
import { buildFarmerClips } from "./Farmer.clips";
import { type FarmerProps } from "./Farmer.types";
import { useSurface } from "../../../shared/surface";
import { useFarmerBlink } from "./useFarmerBlink";
import { ENTITY_GROWTH } from "../entityScale";

// The replacement GLB is 1 unit tall and already faces +X, matching the entity contract.
const MODEL_HEIGHT = 2.3;
const MODEL_YAW = 0;

export default function Farmer({ id = "farmer", position = [0, 0, 0], rotationY = 0, scale = ENTITY_GROWTH * 0.85, animation = "idle", surface, onSelect }: FarmerProps) {
   const { scene, animations } = useGLTF(farmerModelUrl);
   const model = useMemo(() => {
      const root = clone(scene);
      root.traverse((o) => {
         if (!(o instanceof Mesh)) return;
         o.castShadow = o.receiveShadow = true;
         // Preserve the GLB's authored colors and PBR finish; clone for per-instance effects.
         o.material = Array.isArray(o.material)
            ? o.material.map((material) => material.clone())
            : o.material.clone();
      });
      return root;
   }, [scene]);
   const group = useRef<Group>(null);
   useSurface(model, surface);
   const clips = useMemo(() => buildFarmerClips(scene, animations), [scene, animations]);
   const { actions } = useAnimations(clips, group);
   useFarmerBlink(model);

   useEffect(() => {
      const action = actions[animation];
      action?.reset().fadeIn(0.2).play();
      return () => {
         action?.fadeOut(0.2);
      };
   }, [actions, animation]);

   return (
      <group name={id} position={position} rotation={[0, rotationY, 0]} scale={scale} onClick={onSelect && ((e) => (e.stopPropagation(), onSelect(id)))}>
         <group ref={group} rotation={[0, MODEL_YAW, 0]} scale={MODEL_HEIGHT}>
            <primitive object={model} />
         </group>
      </group>
   );
}

useGLTF.preload(farmerModelUrl);
