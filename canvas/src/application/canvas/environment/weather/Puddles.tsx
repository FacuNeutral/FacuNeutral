import type { SmoothedWeather } from "./useWeatherTransition";
import type { ComponentProps } from "react";
import { useCanvasDebug, debugEffectEnabled } from "../../development/debug/debugOptions";
//* @type Component
//* @context Canvas
//* @utility Rain puddles in one instanced draw call that reuse the lake water look (animated teal cells, light cell edges, translucency) on the terrain surface.

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CircleGeometry, InstancedMesh, MeshStandardMaterial, Object3D } from "three";
import type { Puddle, Scenario } from "../../data/scenarioSchema";
import { scenarioSurface } from "../../scene/terrain/terrainSurface";
import { tuneTerrainMaterial } from "../../state/terrainTextureTuning";

const MAX_INSTANCES = 1000;
const LIFT = 0.018;
/** Lake cells are about 0.33 units wide; puddles are small, so their cells are finer. */
const CELL_SCALE = 6;

function createPuddleMaterial() {
   const material = new MeshStandardMaterial({ roughness: 0.22, metalness: 0.04, transparent: true, opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
   const time = { value: 0 };
   const fade = { value: 1 };
   material.userData.time = time;
   material.userData.fade = fade;
   material.onBeforeCompile = (shader) => {
      shader.uniforms.puddleTime = time;
      shader.uniforms.puddleFade = fade;
      shader.vertexShader = "varying vec3 puddleWorld;\nvarying vec2 puddleLocal;\n" + shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
         puddleWorld = (instanceMatrix * vec4(position, 1.0)).xyz;
         puddleLocal = position.xz;
      `);
      shader.fragmentShader = `uniform float puddleTime;
         uniform float puddleFade;
         varying vec3 puddleWorld;
         varying vec2 puddleLocal;
         vec2 puddleHash(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1,311.7)), dot(p,vec2(269.5,183.3)))) * 43758.5453); }
         vec3 puddleCells(vec2 p) {
            vec2 cell = floor(p), f = fract(p); float nearD = 9.0; float farD = 9.0; float tint = 0.0;
            for (int y=-1; y<=1; y++) for (int x=-1; x<=1; x++) {
               vec2 offset = vec2(float(x), float(y)); vec2 hash = puddleHash(cell + offset);
               vec2 site = offset + 0.5 + 0.3 * sin(puddleTime * 0.65 + 6.2831 * hash);
               float d = length(site - f);
               if (d < nearD) { farD = nearD; nearD = d; tint = hash.x; } else farD = min(farD, d);
            }
            return vec3(nearD, farD, tint);
         }
      ` + shader.fragmentShader.replace("#include <map_fragment>", `
         vec3 cells = puddleCells(puddleWorld.xz * ${CELL_SCALE.toFixed(1)} - puddleTime * vec2(0.02, 0.19));
         float edge = 1.0 - smoothstep(0.008, 0.035, cells.y - cells.x);
         // Same palette as the lake, with a lighter rim where the water meets the ground.
         float rim = smoothstep(0.78, 1.0, length(puddleLocal));
         float foam = max(edge * 0.6, rim * 0.7);
         diffuseColor.rgb = mix(vec3(0.005, 0.28, 0.63), vec3(0.015, 0.68, 0.86), cells.z);
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.83, 0.98, 1.0), foam * 0.45);
         diffuseColor.a = mix(0.66, 0.93, foam) * puddleFade;
      `);
   };
   material.customProgramCacheKey = () => "rain-puddle-v1";
   return tuneTerrainMaterial(material, "water");
}

function PuddlesContent({ scene, puddles, amount = 1, weather }: { scene: Scenario; puddles: Puddle[]; amount?: number; weather?: SmoothedWeather }) {
   const mesh = useRef<InstancedMesh>(null);
   const warmed = useRef(false);
   const geometry = useMemo(() => new CircleGeometry(1, 32).rotateX(-Math.PI / 2), []);
   const material = useMemo(() => createPuddleMaterial(), []);
   useEffect(() => () => geometry.dispose(), [geometry]);
   useEffect(() => () => material.dispose(), [material]);

   useLayoutEffect(() => {
      const target = mesh.current;
      if (!target) return;
      const dummy = new Object3D(), shown = puddles.slice(0, MAX_INSTANCES);
      shown.forEach((puddle, i) => {
         // Irregular outline: a stable per-puddle stretch and turn.
         const stretch = 0.7 + 0.3 * Math.abs(Math.sin(i * 12.9898 + puddle.x * 78.233));
         dummy.position.set(puddle.x, scenarioSurface(scene, puddle.x, puddle.z).height + LIFT, puddle.z);
         dummy.rotation.set(0, i * 2.399, 0);
         dummy.scale.set(puddle.radius, 1, puddle.radius * stretch);
         dummy.updateMatrix();
         target.setMatrixAt(i, dummy.matrix);
      });
      target.count = shown.length;
      target.instanceMatrix.needsUpdate = true;
   }, [scene, puddles]);

   useFrame(({ clock }) => {
      if (!mesh.current) return;
      const m = mesh.current.material as MeshStandardMaterial;
      m.userData.time.value = clock.getElapsedTime();
      m.userData.fade.value = weather?.rainAmount ?? amount;
      mesh.current.visible = m.userData.fade.value > 0 || !warmed.current;
      warmed.current = true;
   });

   return <instancedMesh ref={mesh} args={[geometry, material, MAX_INSTANCES]} frustumCulled={false} renderOrder={1} raycast={() => null} />;
}

export default function Puddles(props: ComponentProps<typeof PuddlesContent>) {
   const debug = useCanvasDebug();
   return debugEffectEnabled(debug, "puddles") && !debug?.dryWater ? <PuddlesContent {...props} /> : null;
}
