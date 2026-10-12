//* @type Hook
//* @context Canvas
//* @utility Keeps the farmer's eyelids blinking over any GLB animation.

import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { Mesh, type Material, type MeshStandardMaterial, type Object3D } from "three";

// Eye layout in the GLB's bind-pose model space (1 unit tall, face towards +X).
const EYE_LEFT = [-0.046, 0.812] as const;
const EYE_RIGHT = [0.043, 0.812] as const;
const EYE_RADIUS = [0.029, 0.03] as const;
const FACE_MIN_X = 0.06;

const uniforms = () => ({ uBlink: { value: 0 } });
type FarmerFaceUniforms = ReturnType<typeof uniforms>;

const glslVec = (value: readonly number[]) => `vec2(${value[0]}, ${value[1]})`;

const BLINK_PAINT = /* glsl */ `
   if (vFacePos.x > ${FACE_MIN_X.toFixed(3)}) {
      vec3 skin = pow(vec3(0.98, 0.745, 0.55), vec3(2.2));
      vec3 lash = pow(vec3(0.2, 0.11, 0.08), vec3(2.2));
      vec2 radius = ${glslVec(EYE_RADIUS)};
      vec2 centers[2] = vec2[2](${glslVec(EYE_LEFT)}, ${glslVec(EYE_RIGHT)});
      for (int i = 0; i < 2; i++) {
         vec2 d = (vFacePos.zy - centers[i]) / radius;
         float inside = 1.0 - smoothstep(0.92, 1.0, length(d));
         float edge = mix(1.3, -1.3, uBlink) - 0.2 * (1.0 - d.x * d.x);
         float covered = smoothstep(0.0, 0.06, d.y - edge);
         float line = (1.0 - smoothstep(0.05, 0.14, abs(d.y - edge))) * step(0.01, uBlink);
         diffuseColor.rgb = mix(diffuseColor.rgb, skin, covered * inside);
         diffuseColor.rgb = mix(diffuseColor.rgb, lash, line * inside);
      }
   }
`;

/** Random, natural pauses with quick closes, slower openings and occasional double blinks. */
function createBlinkClock() {
   let next = 1.5 + Math.random() * 3;
   let start = -1;
   let double = false;
   const one = (x: number) => (x < 0.07 ? x / 0.07 : x < 0.2 ? 1 - (x - 0.07) / 0.13 : 0);

   return (time: number) => {
      if (start < 0 && time >= next) {
         start = time;
         double = Math.random() < 0.2;
      }
      if (start < 0) return 0;

      const local = time - start;
      const value = Math.max(one(local), double ? one(local - 0.28) : 0);
      if (local > (double ? 0.5 : 0.25)) {
         start = -1;
         next = time + 2 + Math.random() * 5;
      }
      return value;
   };
}

function patchMaterial(material: MeshStandardMaterial, shared: FarmerFaceUniforms) {
   const originalCompile = material.onBeforeCompile;
   const originalCacheKey = material.customProgramCacheKey.bind(material);

   material.onBeforeCompile = (shader, renderer) => {
      originalCompile(shader, renderer);
      Object.assign(shader.uniforms, shared);
      shader.vertexShader = shader.vertexShader
         .replace("#include <common>", "#include <common>\nvarying vec3 vFacePos;")
         .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFacePos = position;");
      shader.fragmentShader = shader.fragmentShader
         .replace("#include <common>", "#include <common>\nvarying vec3 vFacePos;\nuniform float uBlink;")
         .replace("#include <map_fragment>", `#include <map_fragment>\n${BLINK_PAINT}`);
   };
   material.customProgramCacheKey = () => `${originalCacheKey()}-farmer-blink`;
   material.needsUpdate = true;
}

export function useFarmerBlink(model: Object3D) {
   const face = useMemo(() => {
      const shared = uniforms();
      model.traverse((object) => {
         if (object instanceof Mesh) {
            for (const material of [object.material as Material].flat()) patchMaterial(material as MeshStandardMaterial, shared);
         }
      });
      return { shared, blink: createBlinkClock() };
   }, [model]);

   useFrame(({ clock }) => {
      face.shared.uBlink.value = face.blink(clock.elapsedTime);
   });
}
