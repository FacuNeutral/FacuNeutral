//* @type Component
//* @context Canvas
//* @utility Shared low-poly building blocks (geometries, materials, part, foot, wing) used by the hen and the rooster.

import type { Ref } from "react";
import {
   BoxGeometry,
   ConeGeometry,
   CylinderGeometry,
   IcosahedronGeometry,
   MeshStandardMaterial,
   type BufferGeometry,
   type Group,
   type Material,
} from "three";
import type { ChickenVec3 } from "./Chicken.types";

export const flat = (color: string) => new MeshStandardMaterial({ color, flatShading: true, roughness: 0.85 });

// Geometries and materials are shared by every instance and never disposed per instance.
export const SPHERE = new IcosahedronGeometry(1, 1);
export const FACET = new IcosahedronGeometry(1, 0);
export const BOX = new BoxGeometry(1, 1, 1);
export const LEG = new CylinderGeometry(0.75, 1, 1, 5);
// Square pyramid pointing +X.
export const BEAK = new ConeGeometry(1, 1, 4).rotateY(Math.PI / 4).rotateZ(-Math.PI / 2);
// Square frustum, narrow end up.
export const TAPER = new CylinderGeometry(0.5, 1, 1, 4).rotateY(Math.PI / 4);
// Square frustum, narrow end down.
export const TAPER_DOWN = new CylinderGeometry(1, 0.45, 1, 4).rotateY(Math.PI / 4);

export const EYE_MATERIAL = new MeshStandardMaterial({ color: "#14110e", roughness: 0.35 });

interface PartProps {
   name: string;
   geometry: BufferGeometry;
   material: Material;
   position: ChickenVec3;
   scale: ChickenVec3;
   rotation?: ChickenVec3;
}

export function Part({ name, geometry, material, position, scale, rotation }: PartProps) {
   return (
      <mesh
         name={name}
         geometry={geometry}
         material={material}
         position={position}
         scale={scale}
         rotation={rotation}
         castShadow
         receiveShadow
      />
   );
}

interface FootProps {
   side: 1 | -1;
   footRef: Ref<Group>;
   material: Material;
   legExtra?: number;
}

export function Foot({ side, footRef, material, legExtra = 0 }: FootProps) {
   // Three toes fanned forward and a short one behind.
   const toes = [
      { angle: 0, length: 0.17 },
      { angle: 0.55, length: 0.14 },
      { angle: -0.55, length: 0.14 },
      { angle: Math.PI, length: 0.08 },
   ];
   return (
      <group ref={footRef} name="foot" position={[0.02, 0, side * 0.15]}>
         <Part name="leg" geometry={LEG} material={material} position={[0, 0.14 + legExtra / 2, 0]} scale={[0.04, 0.28 + legExtra, 0.04]} />
         {toes.map(({ angle, length }) => (
            <group key={angle} rotation={[0, -angle, 0]}>
               <Part name="toe" geometry={BOX} material={material} position={[length / 2, 0.016, 0]} scale={[length, 0.032, 0.045]} />
            </group>
         ))}
      </group>
   );
}

interface WingProps {
   side: 1 | -1;
   flapRef: Ref<Group>;
   upper: Material;
   lower: Material;
}

export function Wing({ side, flapRef, upper, lower }: WingProps) {
   return (
      <group ref={flapRef} name="wing" position={[0, 0.55, 0]}>
         <group position={[0, -0.55, 0]} scale={[1, 1, side]}>
            <Part name="wing-upper" geometry={FACET} material={upper} position={[0.0, 0.62, 0.31]} scale={[0.3, 0.2, 0.09]} rotation={[0, -0.12, 0.2]} />
            <Part name="wing-lower" geometry={FACET} material={lower} position={[-0.16, 0.48, 0.31]} scale={[0.3, 0.15, 0.08]} rotation={[0, -0.1, 0.32]} />
         </group>
      </group>
   );
}
