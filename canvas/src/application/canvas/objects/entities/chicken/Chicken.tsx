//* @type Component
//* @context Canvas
//* @utility Low-poly hen built from flat-shaded primitives. Local origin between the feet on the ground, facing +X, Y up.

import useChickenAnimation from "./useChickenAnimation";
import ChickenDust from "./ChickenDust";
import { Crow, Zzz } from "./ChickenStatusEffects";
import { BEAK, BOX, EYE_MATERIAL, Foot, Part, SPHERE, TAPER, TAPER_DOWN, Wing, flat } from "./ChickenParts";
import type { ChickenProps, ChickenVariant } from "./Chicken.types";
import { ENTITY_GROWTH } from "../entityScale";

const shared = {
   red: flat("#e5402a"),
   orange: flat("#f2a01a"),
   eye: EYE_MATERIAL,
};

const makePalette = (body: string, chest: string, wing: string, wingTip: string, tail: string) => ({
   body: flat(body),
   chest: flat(chest),
   wing: flat(wing),
   wingTip: flat(wingTip),
   tail: flat(tail),
   ...shared,
});

type Palette = ReturnType<typeof makePalette>;

const PALETTES: Record<ChickenVariant, Palette> = {
   // Brown plumage with blonde chest and wing tips.
   brown: makePalette("#a8672f", "#e3b970", "#8d5424", "#d9a24f", "#6e3f1a"),
   // Cream-white plumage with soft shadows.
   white: makePalette("#f1e8d6", "#fbf5e6", "#e4d7bd", "#d6c6a6", "#e9ddc6"),
};

function Tail({ palette }: { palette: Palette }) {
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
               <Part name="tail-feather" geometry={TAPER} material={palette.tail} position={[0, length / 2, 0]} scale={[0.17, length, 0.24]} />
            </group>
         ))}
      </group>
   );
}

function Comb({ palette }: { palette: Palette }) {
   const spikes = [
      { x: -0.1, height: 0.15 },
      { x: -0.033, height: 0.25 },
      { x: 0.033, height: 0.2 },
      { x: 0.1, height: 0.12 },
   ];
   return (
      <group name="comb" position={[0.36, 1.08, 0]}>
         <Part name="comb-base" geometry={BOX} material={palette.red} position={[0, 0, 0]} scale={[0.3, 0.07, 0.07]} />
         {spikes.map(({ x, height }) => (
            <Part key={x} name="comb-spike" geometry={TAPER} material={palette.red} position={[x, height / 2, 0]} scale={[0.09, height, 0.07]} rotation={[0, 0, 0.12]} />
         ))}
      </group>
   );
}

const HEAD_PIVOT: [x: number, y: number, z: number] = [0.3, 0.85, 0];

export default function Chicken({
   id = "chicken",
   animation = "idle",
   variant = "brown",
   position = [0, 0, 0],
   rotationY = 0,
   scale = 0.45 * ENTITY_GROWTH,
   onSelect,
}: ChickenProps) {
   const { body, head, wingLeft, wingRight, footLeft, footRight, eyeLeft, eyeRight } = useChickenAnimation(animation);
   const palette = PALETTES[variant];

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
            <Part name="body" geometry={SPHERE} material={palette.body} position={[-0.1, 0.5, 0]} scale={[0.5, 0.34, 0.35]} />
            <Part name="chest" geometry={SPHERE} material={palette.chest} position={[0.2, 0.62, 0]} scale={[0.27, 0.36, 0.28]} />

            <group position={HEAD_PIVOT}>
               <group ref={head}>
                  <group position={[-HEAD_PIVOT[0], -HEAD_PIVOT[1], -HEAD_PIVOT[2]]}>
                     <Part name="head" geometry={SPHERE} material={palette.chest} position={[0.36, 0.94, 0]} scale={[0.17, 0.17, 0.15]} />
                     <Part name="beak" geometry={BEAK} material={palette.orange} position={[0.54, 0.91, 0]} scale={[0.25, 0.09, 0.1]} />
                     <Part name="wattle" geometry={TAPER_DOWN} material={palette.red} position={[0.47, 0.79, 0]} scale={[0.08, 0.17, 0.06]} />
                     <group ref={eyeLeft} position={[0.45, 0.98, 0.12]}>
                        <Part name="eye-left" geometry={SPHERE} material={palette.eye} position={[0, 0, 0]} scale={[0.035, 0.035, 0.035]} />
                     </group>
                     <group ref={eyeRight} position={[0.45, 0.98, -0.12]}>
                        <Part name="eye-right" geometry={SPHERE} material={palette.eye} position={[0, 0, 0]} scale={[0.035, 0.035, 0.035]} />
                     </group>
                     <Comb palette={palette} />
                  </group>
               </group>
            </group>

            <Wing side={1} flapRef={wingLeft} upper={palette.wing} lower={palette.wingTip} />
            <Wing side={-1} flapRef={wingRight} upper={palette.wing} lower={palette.wingTip} />
            <Tail palette={palette} />
         </group>

         <Foot side={1} footRef={footLeft} material={palette.orange} />
         <Foot side={-1} footRef={footRight} material={palette.orange} />
         {animation === "sleep" && <Zzz />}
         {animation === "crow" && <Crow />}
         {animation === "flap" && <ChickenDust />}
      </group>
   );
}
