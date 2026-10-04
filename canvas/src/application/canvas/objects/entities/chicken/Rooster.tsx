//* @type Component
//* @context Canvas
//* @utility Faceted low-poly rooster: orange hackle, rust wings, dark teal body and a fan of arched green tail feathers. Reuses the hen's parts and animation.

import useChickenAnimation from "./useChickenAnimation";
import ChickenDust from "./ChickenDust";
import { Crow, Zzz } from "./ChickenStatusEffects";
import { BEAK, BOX, EYE_MATERIAL, FACET, Foot, Part, SPHERE, TAPER, TAPER_DOWN, Wing, flat } from "./ChickenParts";
import type { ChickenProps, ChickenVec3 } from "./Chicken.types";
import { ENTITY_GROWTH } from "../entityScale";

export const ROOSTER_SCALE = 1.1;
const LIFT = 0.22;
const HEAD_PIVOT: ChickenVec3 = [0.3, 0.85, 0];
const HEAD_LIFT: [x: number, y: number] = [0.06, 0.16];

const C = {
   red: flat("#e0261c"),
   redDark: flat("#b81c16"),
   yellow: flat("#f0b429"),
   amber: flat("#f7a823"),
   orange: flat("#ea7a1a"),
   deepOrange: flat("#d9561a"),
   rust: flat("#a8381c"),
   brown: flat("#7c2b17"),
   teal: flat("#2b7a6c"),
   tealDark: flat("#1d5a50"),
   green: flat("#2f6b54"),
   navy: flat("#2b3b5e"),
   slate: flat("#3b5d78"),
   charcoal: flat("#1f2a2c"),
   white: flat("#dfe4e6"),
   eye: EYE_MATERIAL,
};

type Facet = { name: string; material: keyof typeof C; position: ChickenVec3; scale: ChickenVec3; rotation?: ChickenVec3 };

// Elongated feather patches placed on one side (z >= 0) and mirrored. They point down along the neck, breast and shoulders.
const SIDE_FACETS: Facet[] = [
   { name: "neck-a", material: "amber", position: [0.37, 1.02, 0.1], scale: [0.06, 0.2, 0.05], rotation: [0, 0, 0.25] },
   { name: "neck-b", material: "orange", position: [0.3, 0.95, 0.14], scale: [0.07, 0.2, 0.05], rotation: [0, 0.2, 0.2] },
   { name: "neck-c", material: "deepOrange", position: [0.22, 0.97, 0.13], scale: [0.07, 0.2, 0.05], rotation: [0, 0.2, 0.35] },
   { name: "breast-a", material: "amber", position: [0.4, 0.86, 0.1], scale: [0.07, 0.2, 0.06], rotation: [0, 0.2, 0.15] },
   { name: "breast-b", material: "orange", position: [0.37, 0.74, 0.14], scale: [0.07, 0.19, 0.06], rotation: [0, 0.3, 0.1] },
   { name: "breast-c", material: "deepOrange", position: [0.3, 0.8, 0.18], scale: [0.08, 0.2, 0.06], rotation: [0, 0.3, 0.1] },
   { name: "shoulder-a", material: "rust", position: [0.12, 0.86, 0.2], scale: [0.08, 0.22, 0.06], rotation: [0, 0.1, 0.5] },
   { name: "shoulder-b", material: "orange", position: [0.0, 0.86, 0.22], scale: [0.08, 0.22, 0.06], rotation: [0, 0.1, 0.6] },
   { name: "saddle-a", material: "orange", position: [-0.3, 0.84, 0.12], scale: [0.07, 0.2, 0.07], rotation: [0, 0.1, 1.0] },
   { name: "saddle-b", material: "brown", position: [-0.22, 0.8, 0.2], scale: [0.07, 0.2, 0.06], rotation: [0, 0.1, 0.9] },
   { name: "flank-a", material: "slate", position: [0.02, 0.5, 0.29], scale: [0.14, 0.1, 0.05], rotation: [0, 0, 0.3] },
   { name: "flank-b", material: "teal", position: [0.2, 0.46, 0.26], scale: [0.12, 0.1, 0.05], rotation: [0, 0.2, 0] },
];

// Tail feathers fanned from nearly upright to nearly horizontal, tips drooping backwards.
const FEATHERS = [
   { angle: 0.12, length: 1.0, bend: 0.55, material: "tealDark", z: 0 },
   { angle: 0.4, length: 0.95, bend: 0.5, material: "teal", z: 0.05 },
   { angle: 0.4, length: 0.95, bend: 0.5, material: "navy", z: -0.05 },
   { angle: 0.7, length: 0.84, bend: 0.45, material: "green", z: 0.08 },
   { angle: 0.7, length: 0.84, bend: 0.45, material: "charcoal", z: -0.08 },
   { angle: 1.0, length: 0.7, bend: 0.4, material: "teal", z: 0.1 },
   { angle: 1.0, length: 0.7, bend: 0.4, material: "tealDark", z: -0.1 },
   { angle: 1.3, length: 0.54, bend: 0.3, material: "green", z: 0.06 },
   { angle: 1.3, length: 0.54, bend: 0.3, material: "navy", z: -0.06 },
] as const;

function Tail() {
   return (
      <group name="tail" position={[-0.44, 0.55, 0]}>
         {FEATHERS.map(({ angle, length, bend, material, z }) => (
            <group key={`${angle}-${z}`} position={[0, 0, z]} rotation={[0, 0, angle]}>
               <Part name="tail-feather" geometry={FACET} material={C[material]} position={[0, length * 0.3, 0]} scale={[0.1, length * 0.34, 0.07]} />
               <group position={[0, length * 0.58, 0]} rotation={[0, 0, bend]}>
                  <Part name="tail-feather-tip" geometry={FACET} material={C[material === "teal" ? "green" : "teal"]} position={[0, length * 0.2, 0]} scale={[0.09, length * 0.26, 0.06]} />
               </group>
            </group>
         ))}
         <Part name="tail-white" geometry={FACET} material={C.white} position={[0.02, -0.02, 0]} scale={[0.16, 0.05, 0.14]} rotation={[0, 0, 0.5]} />
      </group>
   );
}

function Comb() {
   const spikes = [
      { x: -0.12, height: 0.14 },
      { x: -0.06, height: 0.24 },
      { x: 0, height: 0.2 },
      { x: 0.06, height: 0.26 },
      { x: 0.12, height: 0.13 },
   ];
   return (
      <group name="comb" position={[0.36, 1.1, 0]}>
         <Part name="comb-base" geometry={BOX} material={C.red} position={[0, 0, 0]} scale={[0.34, 0.08, 0.08]} />
         {spikes.map(({ x, height }) => (
            <Part key={x} name="comb-spike" geometry={TAPER} material={x > 0 ? C.redDark : C.red} position={[x, height / 2, 0]} scale={[0.1, height, 0.07]} rotation={[0, 0, 0.12]} />
         ))}
      </group>
   );
}

export default function Rooster({
   id = "rooster",
   animation = "idle",
   position = [0, 0, 0],
   rotationY = 0,
   scale = 0.5 * ENTITY_GROWTH,
   onSelect,
}: Omit<ChickenProps, "variant">) {
   const { body, head, wingLeft, wingRight, footLeft, footRight, eyeLeft, eyeRight } = useChickenAnimation(animation, LIFT);

   return (
      <group
         name="rooster"
         position={position}
         rotation={[0, rotationY, 0]}
         scale={scale * ROOSTER_SCALE}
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
            <Part name="body" geometry={SPHERE} material={C.tealDark} position={[-0.1, 0.5, 0]} scale={[0.5, 0.36, 0.33]} rotation={[0, 0, 0.4]} />
            <Part name="belly" geometry={FACET} material={C.charcoal} position={[0.02, 0.36, 0]} scale={[0.4, 0.2, 0.3]} />
            <Part name="chest" geometry={SPHERE} material={C.green} position={[0.22, 0.66, 0]} scale={[0.28, 0.36, 0.28]} />
            {SIDE_FACETS.flatMap(({ name, material, position: [x, y, z], scale: s, rotation }) =>
               ([1, -1] as const).map((side) => (
                  <Part
                     key={`${name}-${side}`}
                     name={name}
                     geometry={FACET}
                     material={C[material]}
                     position={[x, y, z * side]}
                     scale={s}
                     rotation={rotation ? [rotation[0], rotation[1] * side, rotation[2]] : undefined}
                  />
               )),
            )}

            <group position={HEAD_PIVOT}>
               <group ref={head}>
                  <group position={[-HEAD_PIVOT[0] + HEAD_LIFT[0], -HEAD_PIVOT[1] + HEAD_LIFT[1], -HEAD_PIVOT[2]]}>
                     <Part name="head" geometry={SPHERE} material={C.red} position={[0.36, 0.94, 0]} scale={[0.17, 0.17, 0.15]} />
                     <Part name="beak" geometry={BEAK} material={C.yellow} position={[0.54, 0.91, 0]} scale={[0.25, 0.09, 0.1]} />
                     <Part name="wattle" geometry={TAPER_DOWN} material={C.redDark} position={[0.47, 0.79, 0]} scale={[0.11, 0.27, 0.08]} />
                     <group ref={eyeLeft} position={[0.45, 0.98, 0.12]}>
                        <Part name="eye-left" geometry={SPHERE} material={C.eye} position={[0, 0, 0]} scale={[0.035, 0.035, 0.035]} />
                     </group>
                     <group ref={eyeRight} position={[0.45, 0.98, -0.12]}>
                        <Part name="eye-right" geometry={SPHERE} material={C.eye} position={[0, 0, 0]} scale={[0.035, 0.035, 0.035]} />
                     </group>
                     <Comb />
                  </group>
               </group>
            </group>

            <Wing side={1} flapRef={wingLeft} upper={C.rust} lower={C.orange} />
            <Wing side={-1} flapRef={wingRight} upper={C.rust} lower={C.orange} />
            <Tail />
         </group>

         <Foot side={1} footRef={footLeft} material={C.amber} legExtra={LIFT} />
         <Foot side={-1} footRef={footRight} material={C.amber} legExtra={LIFT} />
         {animation === "sleep" && <Zzz />}
         {animation === "crow" && <Crow />}
         {animation === "flap" && <ChickenDust />}
      </group>
   );
}
