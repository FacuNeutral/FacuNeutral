//* @type Component
//* @context Canvas
//* @utility Female farmer loaded from a skinned GLB. Local origin between the feet, facing +X, Y up.

import { useEffect, useMemo, useRef } from "react";
import { useAnimations, useGLTF } from "@react-three/drei";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { Group } from "three";
import farmerUrl from "../../../models/female-farmer-model.glb?url";
import type { FarmerProps } from "./Farmer.types";

// The model is 1 unit tall and faces +Z; the entity contract is ~2.3 units tall facing +X.
const MODEL_HEIGHT = 2.3;
const MODEL_YAW = Math.PI / 2;

export default function Farmer({ id = "farmer", position = [0, 0, 0], rotationY = 0, scale = 1, animation = "walk", onSelect }: FarmerProps) {
   const { scene, animations } = useGLTF(farmerUrl);
   const model = useMemo(() => clone(scene), [scene]);
   const group = useRef<Group>(null);
   const { actions } = useAnimations(animations, group);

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

useGLTF.preload(farmerUrl);
