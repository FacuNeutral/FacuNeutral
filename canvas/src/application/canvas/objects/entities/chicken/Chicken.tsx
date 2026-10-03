//* @type Component
//* @context Canvas
//* @utility Low-poly hen built from flat-shaded primitives. Local origin between the feet on the ground, facing +X, Y up.

import { useRef, type Ref } from "react";
import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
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
import type { ChickenAnimation, ChickenProps, ChickenVec3 } from "./Chicken.types";

const flat = (color: string) => new MeshStandardMaterial({ color, flatShading: true, roughness: 0.85 });

// Geometries and materials are shared by every instance and never disposed per instance.
const SPHERE = new IcosahedronGeometry(1, 1);
const FACET = new IcosahedronGeometry(1, 0);
const BOX = new BoxGeometry(1, 1, 1);
const LEG = new CylinderGeometry(0.75, 1, 1, 5);
// Square pyramid pointing +X.
const BEAK = new ConeGeometry(1, 1, 4).rotateY(Math.PI / 4).rotateZ(-Math.PI / 2);
// Square frustum, narrow end up.
const TAPER = new CylinderGeometry(0.5, 1, 1, 4).rotateY(Math.PI / 4);
// Square frustum, narrow end down.
const TAPER_DOWN = new CylinderGeometry(1, 0.45, 1, 4).rotateY(Math.PI / 4);

const MATERIAL = {
   body: flat("#f4ead0"),
   chest: flat("#f8f0da"),
   wing: flat("#e9d8ac"),
   wingTip: flat("#e6d3a6"),
   tail: flat("#e9d8ae"),
   red: flat("#e5402a"),
   orange: flat("#f2a01a"),
   eye: new MeshStandardMaterial({ color: "#14110e", roughness: 0.35 }),
};

interface PartProps {
   name: string;
   geometry: BufferGeometry;
   material: Material;
   position: ChickenVec3;
   scale: ChickenVec3;
   rotation?: ChickenVec3;
}

function Part({ name, geometry, material, position, scale, rotation }: PartProps) {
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

function Foot({ side, footRef }: { side: 1 | -1; footRef: Ref<Group> }) {
   // Three toes fanned forward and a short one behind.
   const toes = [
      { angle: 0, length: 0.17 },
      { angle: 0.55, length: 0.14 },
      { angle: -0.55, length: 0.14 },
      { angle: Math.PI, length: 0.08 },
   ];
   return (
      <group ref={footRef} name="foot" position={[0.02, 0, side * 0.15]}>
         <Part name="leg" geometry={LEG} material={MATERIAL.orange} position={[0, 0.14, 0]} scale={[0.04, 0.28, 0.04]} />
         {toes.map(({ angle, length }) => (
            <group key={angle} rotation={[0, -angle, 0]}>
               <Part
                  name="toe"
                  geometry={BOX}
                  material={MATERIAL.orange}
                  position={[length / 2, 0.016, 0]}
                  scale={[length, 0.032, 0.045]}
               />
            </group>
         ))}
      </group>
   );
}

function Wing({ side, flapRef }: { side: 1 | -1; flapRef: Ref<Group> }) {
   return (
      <group ref={flapRef} name="wing" position={[0, 0.55, 0]}>
         <group position={[0, -0.55, 0]} scale={[1, 1, side]}>
         <Part
            name="wing-upper"
            geometry={FACET}
            material={MATERIAL.wing}
            position={[0.0, 0.62, 0.31]}
            scale={[0.3, 0.2, 0.09]}
            rotation={[0, -0.12, 0.2]}
         />
         <Part
            name="wing-lower"
            geometry={FACET}
            material={MATERIAL.wingTip}
            position={[-0.16, 0.48, 0.31]}
            scale={[0.3, 0.15, 0.08]}
            rotation={[0, -0.1, 0.32]}
         />
         </group>
      </group>
   );
}

function Tail() {
   // Three feathers fanned from the rear, from nearly upright to nearly horizontal.
   const feathers = [
      { angle: 0.5, length: 0.56 },
      { angle: 0.95, length: 0.46 },
      { angle: 1.4, length: 0.38 },
   ];
   return (
      <group name="tail" position={[-0.47, 0.5, 0]}>
         {feathers.map(({ angle, length }) => (
            <group key={angle} rotation={[0, 0, angle]}>
               <Part
                  name="tail-feather"
                  geometry={TAPER}
                  material={MATERIAL.tail}
                  position={[0, length / 2, 0]}
                  scale={[0.17, length, 0.24]}
               />
            </group>
         ))}
      </group>
   );
}

function Comb() {
   const spikes = [
      { x: -0.1, height: 0.15 },
      { x: -0.033, height: 0.25 },
      { x: 0.033, height: 0.2 },
      { x: 0.1, height: 0.12 },
   ];
   return (
      <group name="comb" position={[0.36, 1.08, 0]}>
         <Part name="comb-base" geometry={BOX} material={MATERIAL.red} position={[0, 0, 0]} scale={[0.3, 0.07, 0.07]} />
         {spikes.map(({ x, height }) => (
            <Part
               key={x}
               name="comb-spike"
               geometry={TAPER}
               material={MATERIAL.red}
               position={[x, height / 2, 0]}
               scale={[0.09, height, 0.07]}
               rotation={[0, 0, 0.12]}
            />
         ))}
      </group>
   );
}

const HEAD_PIVOT: ChickenVec3 = [0.3, 0.85, 0];
// Point the body pitches around (center of the torso).
const BODY_PIVOT: [x: number, y: number] = [-0.1, 0.5];
const EYE_OPEN: ChickenVec3 = [1, 1, 1];
const EYE_CLOSED: ChickenVec3 = [1.15, 0.2, 1.4];

function useChickenAnimation(animation: ChickenAnimation) {
   const body = useRef<Group>(null);
   const head = useRef<Group>(null);
   const wingLeft = useRef<Group>(null);
   const wingRight = useRef<Group>(null);
   const footLeft = useRef<Group>(null);
   const footRight = useRef<Group>(null);
   const eyeLeft = useRef<Group>(null);
   const eyeRight = useRef<Group>(null);
   const clock = useRef(0);
   const sleepBlend = useRef(0);

   useFrame((_, delta) => {
      clock.current += delta;
      if (animation !== "sleep") sleepBlend.current = 0;
      const t = clock.current;
      let bodyY = 0;
      let bodyPitch = 0;
      let headPitch = 0;
      let wingFlap = 0;
      let squash = 1;
      let feetFollowBody = false;
      let stride = 0;
      let eyesClosed = false;

      switch (animation) {
         case "idle":
            bodyY = Math.sin(t * 2) * 0.01;
            headPitch = Math.sin(t * 1.3) * 0.08;
            break;
         case "walk":
            bodyY = Math.abs(Math.sin(t * 8)) * 0.04;
            bodyPitch = Math.sin(t * 8) * 0.03;
            headPitch = Math.sin(t * 16) * 0.1;
            stride = t * 8;
            break;
         case "peck": {
            // Smooth down-and-up cycle; at the bottom the beak touches the ground.
            const p = Math.pow(Math.max(0, Math.sin(t * 5)), 0.7);
            bodyPitch = 0.15 + 0.7 * p;
            headPitch = 0.1 + 0.75 * p;
            bodyY = -0.1 * p;
            break;
         }
         case "sleep": {
            // Ease the body down slowly after entering the state.
            sleepBlend.current = Math.min(1, sleepBlend.current + delta * 1.2);
            const s = sleepBlend.current * sleepBlend.current * (3 - 2 * sleepBlend.current);
            headPitch = 1.0 * s;
            bodyY = -0.1 * s;
            squash = 1 - 0.05 * s + Math.sin(t * 1.5) * 0.012;
            eyesClosed = true;
            break;
         }
         case "flap": {
            // Repeated jumps: parabolic arc with a brief landing between them.
            const phase = (t * 2.2) % 1;
            bodyY = 4 * phase * (1 - phase) * 0.45;
            bodyPitch = -0.08;
            wingFlap = 0.6 + Math.sin(t * 28) * 0.7;
            feetFollowBody = true;
            break;
         }
      }

      if (body.current) {
         // Rotate around the torso center instead of the ground pivot.
         const [px, py] = BODY_PIVOT;
         const cos = Math.cos(bodyPitch);
         const sin = Math.sin(bodyPitch);
         body.current.position.x = px - (px * cos + py * sin);
         body.current.position.y = bodyY + py - (-px * sin + py * cos);
         body.current.rotation.z = -bodyPitch;
         body.current.scale.y = squash;
      }
      if (head.current) head.current.rotation.z = -headPitch;
      if (wingLeft.current) wingLeft.current.rotation.x = wingFlap;
      if (wingRight.current) wingRight.current.rotation.x = -wingFlap;

      const feet = [
         { ref: footLeft, phase: stride },
         { ref: footRight, phase: stride + Math.PI },
      ];
      for (const { ref, phase } of feet) {
         const foot = ref.current;
         if (!foot) continue;
         foot.position.x = 0.02 + (stride ? Math.sin(phase) * 0.12 : 0);
         foot.position.y = feetFollowBody ? bodyY : stride ? Math.max(0, Math.cos(phase)) * 0.07 : 0;
         foot.rotation.z = stride ? -Math.cos(phase) * 0.25 : 0;
      }

      for (const eye of [eyeLeft.current, eyeRight.current]) {
         if (eye) eye.scale.set(...(eyesClosed ? EYE_CLOSED : EYE_OPEN));
      }
   });

   return { body, head, wingLeft, wingRight, footLeft, footRight, eyeLeft, eyeRight };
}

function Zzz() {
   return (
      <Html position={[0.3, 1.5, 0]} center zIndexRange={[10, 0]} style={{ pointerEvents: "none" }}>
         <style>{`
            @keyframes chicken-zzz {
               0% { opacity: 0; transform: translate(0, 8px) scale(0.5); }
               20% { opacity: 1; }
               100% { opacity: 0; transform: translate(14px, -26px) scale(1.2); }
            }
            .chicken-zzz { position: absolute; left: 0; bottom: 0; color: #fff; font: bold 18px sans-serif;
               text-shadow: 0 0 3px rgba(0,0,0,0.6); opacity: 0; animation: chicken-zzz 1.5s linear infinite; }
         `}</style>
         {[0, 0.5, 1].map((delay) => (
            <span key={delay} className="chicken-zzz" style={{ animationDelay: `${delay}s` }}>
               z
            </span>
         ))}
      </Html>
   );
}
export default function Chicken({
   id = "chicken",
   animation = "idle",
   position = [0, 0, 0],
   rotationY = 0,
   scale = 1,
   onSelect,
}: ChickenProps) {
   const { body, head, wingLeft, wingRight, footLeft, footRight, eyeLeft, eyeRight } = useChickenAnimation(animation);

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
         <group ref={body}>
            <Part name="body" geometry={SPHERE} material={MATERIAL.body} position={[-0.1, 0.5, 0]} scale={[0.5, 0.34, 0.35]} />
            <Part name="chest" geometry={SPHERE} material={MATERIAL.chest} position={[0.2, 0.62, 0]} scale={[0.27, 0.36, 0.28]} />

            <group position={HEAD_PIVOT}>
               <group ref={head}>
                  <group position={[-HEAD_PIVOT[0], -HEAD_PIVOT[1], -HEAD_PIVOT[2]]}>
                     <Part name="head" geometry={SPHERE} material={MATERIAL.chest} position={[0.36, 0.94, 0]} scale={[0.17, 0.17, 0.15]} />
                     <Part name="beak" geometry={BEAK} material={MATERIAL.orange} position={[0.54, 0.91, 0]} scale={[0.25, 0.09, 0.1]} />
                     <Part name="wattle" geometry={TAPER_DOWN} material={MATERIAL.red} position={[0.47, 0.79, 0]} scale={[0.08, 0.17, 0.06]} />
                     <group ref={eyeLeft} position={[0.45, 0.98, 0.12]}>
                        <Part name="eye-left" geometry={SPHERE} material={MATERIAL.eye} position={[0, 0, 0]} scale={[0.035, 0.035, 0.035]} />
                     </group>
                     <group ref={eyeRight} position={[0.45, 0.98, -0.12]}>
                        <Part name="eye-right" geometry={SPHERE} material={MATERIAL.eye} position={[0, 0, 0]} scale={[0.035, 0.035, 0.035]} />
                     </group>
                     <Comb />
                  </group>
               </group>
            </group>

            <Wing side={1} flapRef={wingLeft} />
            <Wing side={-1} flapRef={wingRight} />
            <Tail />
         </group>

         <Foot side={1} footRef={footLeft} />
         <Foot side={-1} footRef={footRight} />
         {animation === "sleep" && <Zzz />}
      </group>
   );
}


