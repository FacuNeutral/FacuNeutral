//* @type Component
//* @context Canvas
//* @utility Female farmer loaded from a skinned GLB. Local origin between the feet, facing +X, Y up.

import { useEffect, useMemo, useRef } from "react";
import { useAnimations, useGLTF } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { Mesh, MeshStandardMaterial, PMREMGenerator, type Group, type Texture, type WebGLRenderer } from "three";
import farmerUrl from "../../../models/female-farmer-model.glb?url";
import { buildFarmerClips } from "./Farmer.clips";
import { FARMER_SECONDARY_ANIMATIONS, type FarmerProps } from "./Farmer.types";
import { useFarmerSecondary } from "./useFarmerSecondary";
import { ENTITY_GROWTH } from "../entityScale";

// The model is 1 unit tall and faces +Z; the entity contract is ~2.3 units tall facing +X.
const MODEL_HEIGHT = 2.3;
const MODEL_YAW = Math.PI / 2;

let studioEnv: Texture | undefined;
/** Soft studio reflections shared by every farmer, generated once without network access. */
function getStudioEnv(gl: WebGLRenderer) {
   if (!studioEnv) {
      const pmrem = new PMREMGenerator(gl);
      studioEnv = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
   }
   return studioEnv;
}

export default function Farmer({ id = "farmer", position = [0, 0, 0], rotationY = 0, scale = ENTITY_GROWTH * 0.85, animation = "walk", secondary = FARMER_SECONDARY_ANIMATIONS, onSelect }: FarmerProps) {
   const { scene, animations } = useGLTF(farmerUrl);
   const gl = useThree((s) => s.gl);
   const model = useMemo(() => {
      const root = clone(scene);
      const env = getStudioEnv(gl);
      root.traverse((o) => {
         if (!(o instanceof Mesh)) return;
         o.castShadow = o.receiveShadow = true;
         const mat = (o.material as MeshStandardMaterial).clone();
         mat.roughness = 0.7;
         mat.metalness = 0.05;
         mat.envMap = env;
         mat.envMapIntensity = 0.45;
         o.material = mat;
      });
      return root;
   }, [scene, gl]);
   const group = useRef<Group>(null);
   const clips = useMemo(() => buildFarmerClips(scene, animations), [scene, animations]);
   const { actions } = useAnimations(clips, group);
   useFarmerSecondary(model, secondary);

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
