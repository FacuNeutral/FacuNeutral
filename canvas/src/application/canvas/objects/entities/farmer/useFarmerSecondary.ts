//* @type Hook
//* @context Canvas
//* @utility Secondary farmer animations (blink, mouth). They are painted in the material shader over the model's own texture, so they follow every main clip and can be switched on/off independently.

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Mesh, type Material, type MeshStandardMaterial, type Object3D } from "three";
import type { FarmerSecondaryAnimation } from "./Farmer.types";

// Face layout in the GLB's bind-pose model space (1 unit tall, face towards +Z); measured on a front render of the mesh.
const EYE_LEFT = [-0.046, 0.812] as const;
const EYE_RIGHT = [0.043, 0.812] as const;
const EYE_RADIUS = [0.029, 0.03] as const;
const MOUTH_CENTER = [0, 0.762] as const;
const MOUTH_RADIUS = [0.034, 0.018] as const;
const FACE_MIN_Z = 0.06;

const uniforms = () => ({ uBlink: { value: 0 }, uMouth: { value: 0 } });
export type FarmerFaceUniforms = ReturnType<typeof uniforms>;

const GLSL_VEC = (v: readonly number[]) => `vec2(${v[0]}, ${v[1]})`;

const FRAGMENT_PAINT = /* glsl */ `
   #include <map_fragment>
   if (vFacePos.z > ${FACE_MIN_Z.toFixed(3)}) {
      vec3 skin = pow(vec3(0.98, 0.745, 0.55), vec3(2.2));
      vec3 lash = pow(vec3(0.2, 0.11, 0.08), vec3(2.2));
      vec3 lip = pow(vec3(0.62, 0.3, 0.25), vec3(2.2));
      vec2 radius = ${GLSL_VEC(EYE_RADIUS)};

      // Eyelids come down from the top of each eye; the lash line rides the lid edge.
      vec2 centers[2] = vec2[2](${GLSL_VEC(EYE_LEFT)}, ${GLSL_VEC(EYE_RIGHT)});
      for (int i = 0; i < 2; i++) {
         vec2 d = (vFacePos.xy - centers[i]) / radius;
         float inside = 1.0 - smoothstep(0.92, 1.0, length(d));
         float edge = mix(1.3, -1.3, uBlink) - 0.2 * (1.0 - d.x * d.x);
         float covered = smoothstep(0.0, 0.06, d.y - edge);
         float line = (1.0 - smoothstep(0.05, 0.14, abs(d.y - edge))) * step(0.01, uBlink);
         diffuseColor.rgb = mix(diffuseColor.rgb, skin, covered * inside);
         diffuseColor.rgb = mix(diffuseColor.rgb, lash, line * inside);
      }

      // The lips close from the outside in over the open smile, then a closed-lip line appears.
      vec2 m = (vFacePos.xy - ${GLSL_VEC(MOUTH_CENTER)}) / ${GLSL_VEC(MOUTH_RADIUS)};
      float mouthInside = 1.0 - smoothstep(0.9, 1.0, length(m));
      float mouthCover = smoothstep(0.0, 0.08, abs(m.y) - (1.0 - uMouth));
      diffuseColor.rgb = mix(diffuseColor.rgb, skin, mouthCover * mouthInside * step(0.01, uMouth));
      float smileY = 0.18 * m.x * m.x - 0.05;
      float lipLine = (1.0 - smoothstep(0.04, 0.12, abs(m.y - smileY))) * (1.0 - smoothstep(0.78, 0.92, abs(m.x))) * smoothstep(0.7, 1.0, uMouth);
      diffuseColor.rgb = mix(diffuseColor.rgb, lip, lipLine);
   }
`;

/** Eyelid closure over time (0 = open, 1 = closed): random pauses, a quick close, a slightly slower open, sometimes a double blink. */
function createBlinkClock() {
   let next = 1.5 + Math.random() * 3;
   let start = -1;
   let double = false;
   const one = (x: number) => (x < 0.07 ? x / 0.07 : x < 0.2 ? 1 - (x - 0.07) / 0.13 : 0);
   return (t: number) => {
      if (start < 0 && t >= next) {
         start = t;
         double = Math.random() < 0.2;
      }
      if (start < 0) return 0;
      const local = t - start;
      const value = Math.max(one(local), double ? one(local - 0.28) : 0);
      if (local > (double ? 0.5 : 0.25)) {
         start = -1;
         next = t + 2 + Math.random() * 5;
      }
      return value;
   };
}

/** Mouth closure over time (0 = open smile, 1 = lips closed): now and then the smile closes for a moment. */
function createMouthClock() {
   let next = 3 + Math.random() * 4;
   let start = -1;
   let length = 1;
   return (t: number) => {
      if (start < 0 && t >= next) {
         start = t;
         length = 0.9 + Math.random() * 1.2;
      }
      if (start < 0) return 0;
      const x = (t - start) / length;
      if (x >= 1) {
         start = -1;
         next = t + 3 + Math.random() * 6;
         return 0;
      }
      return Math.min(1, Math.sin(Math.PI * x) * 1.6);
   };
}

function patchMaterial(material: MeshStandardMaterial, shared: FarmerFaceUniforms) {
   material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared);
      shader.vertexShader = shader.vertexShader
         .replace("#include <common>", "#include <common>\nvarying vec3 vFacePos;")
         .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFacePos = position;");
      shader.fragmentShader = shader.fragmentShader
         .replace("#include <common>", "#include <common>\nvarying vec3 vFacePos;\nuniform float uBlink;\nuniform float uMouth;")
         .replace("#include <map_fragment>", FRAGMENT_PAINT);
   };
   material.customProgramCacheKey = () => "farmer-face";
   material.needsUpdate = true;
}

/** Paints the blink and the mouth closing straight onto the farmer's texture, driven by independent random clocks. */
export function useFarmerSecondary(model: Object3D, enabled: readonly FarmerSecondaryAnimation[]) {
   const face = useMemo(() => {
      const shared = uniforms();
      model.traverse((o) => {
         if (o instanceof Mesh) for (const material of [o.material as Material].flat()) patchMaterial(material as MeshStandardMaterial, shared);
      });
      return { shared, blink: createBlinkClock(), mouth: createMouthClock() };
   }, [model]);

   const state = useRef({ blink: false, mouth: false });
   state.current = { blink: enabled.includes("blink"), mouth: enabled.includes("mouth") };

   useFrame(({ clock }) => {
      const t = clock.elapsedTime;
      face.shared.uBlink.value = state.current.blink ? face.blink(t) : 0;
      face.shared.uMouth.value = state.current.mouth ? face.mouth(t) : 0;
   });
}
