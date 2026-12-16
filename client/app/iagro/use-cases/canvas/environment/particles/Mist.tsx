import type { SmoothedWeather } from "../weather/useWeatherTransition";
import type { ComponentProps } from "react";
import { useCanvasDebug, debugEffectEnabled } from "../../development/debug/debugOptions";
//* @type Component
//* @context Canvas
//* @utility Soft drifting mist patches in one instanced draw call; they make the fog denser in some zones and thinner in others.

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, InstancedBufferAttribute, InstancedMesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3 } from "three";
import { TILE_SIZE } from "../../scene/terrain/terrain.types";
import { resolveTimeOfDay } from "../lighting/timeOfDay";
import { tintForWeather } from "../weather/weatherMode";
import { windDirection } from "../weather/wind";

const MAX_PATCHES = 160;
/** Patches per square world unit. */
const DENSITY = 0.07;

export interface MistProps {
   weather?: SmoothedWeather;
   hour?: number;
   tiles: number;
   color: string;
   /** Fog opacity in [0, 1]; scales how visible the patches are. */
   opacity: number;
   seed?: number;
}

const vertexShader = /* glsl */ `
uniform float uTime;
uniform vec2 uDir;
uniform vec3 uBoxMin;
uniform vec3 uBoxSize;
attribute vec4 aSeed;
attribute vec4 aShape;
varying vec2 vUv;
varying float vAlpha;
void main() {
   float speed = 0.12 + 0.12 * aShape.z;
   vec2 local = mod(aSeed.xy * uBoxSize.xz + uDir * uTime * speed, uBoxSize.xz);
   vec2 xz = uBoxMin.xz + local;
   // Patches slowly swell and thin out, so the dense zones move over time.
   float breathe = 0.65 + 0.35 * sin(uTime * (0.08 + 0.06 * aShape.w) + aSeed.w * 6.2832);
   float edge = min(min(local.x, uBoxSize.x - local.x), min(local.y, uBoxSize.z - local.y));
   vAlpha = breathe * smoothstep(0.0, 3.0, edge);
   vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
   vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
   float width = aShape.x * (0.8 + 0.4 * breathe);
   vec3 center = vec3(xz.x, aSeed.z, xz.y);
   vUv = uv;
   gl_Position = projectionMatrix * viewMatrix * vec4(center + right * position.x * width + up * position.y * aShape.y, 1.0);
}
`;

const fragmentShader = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying vec2 vUv;
varying float vAlpha;
void main() {
   float d = length(vUv * 2.0 - 1.0);
   float alpha = pow(1.0 - smoothstep(0.0, 1.0, d), 1.8) * vAlpha * uOpacity;
   if (alpha < 0.004) discard;
   gl_FragColor = vec4(uColor, alpha);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
}
`;

function seededRandom(seed: number) {
   let state = (Math.floor(seed) % 2147483646) + 1;
   return () => ((state = (state * 16807) % 2147483647) - 1) / 2147483646;
}

function MistContent({ tiles, color, opacity, seed = 1, weather, hour = 12 }: MistProps) {
   const mesh = useRef<InstancedMesh>(null);
   const warmed = useRef(false);
   const skyColor = useMemo(() => resolveTimeOfDay(hour).sky[2], [hour]);
   const geometry = useMemo(() => {
      const plane = new PlaneGeometry(1, 1);
      const random = seededRandom(seed * 15485863 + 11);
      const seedData = new Float32Array(MAX_PATCHES * 4);
      const shapeData = new Float32Array(MAX_PATCHES * 4);
      for (let i = 0; i < MAX_PATCHES; i++) {
         seedData.set([random(), random(), 0.2 + random() * 1.2, random()], i * 4);
         shapeData.set([4 + random() * 5, 1.8 + random() * 1.8, random(), random()], i * 4);
      }
      plane.setAttribute("aSeed", new InstancedBufferAttribute(seedData, 4));
      plane.setAttribute("aShape", new InstancedBufferAttribute(shapeData, 4));
      return plane;
   }, [seed]);
   const material = useMemo(() => new ShaderMaterial({
      vertexShader, fragmentShader, transparent: true, depthWrite: false, depthTest: true,
      uniforms: {
         uTime: { value: 0 }, uDir: { value: new Vector2(1, 0) }, uBoxMin: { value: new Vector3() }, uBoxSize: { value: new Vector3() },
         uColor: { value: new Color() }, uOpacity: { value: 0 },
      },
   }), []);
   useEffect(() => () => geometry.dispose(), [geometry]);
   useEffect(() => () => material.dispose(), [material]);

   const size = tiles * TILE_SIZE;
   const count = Math.min(MAX_PATCHES, Math.max(12, Math.round(DENSITY * size * size)));
   useEffect(() => {
      if (!mesh.current) return;
      const u = (mesh.current.material as ShaderMaterial).uniforms, start = -Math.floor(tiles / 2) * TILE_SIZE - TILE_SIZE / 2;
      u.uDir.value.set(...windDirection(seed));
      u.uBoxMin.value.set(start, 0, start);
      u.uBoxSize.value.set(size, 3, size);
      u.uColor.value.set(color);
      // Patches are faint on their own and stack where they overlap.
      u.uOpacity.value = 0.1 * opacity;
      mesh.current.count = count;
   }, [tiles, size, color, opacity, seed, count]);

   useFrame(({ clock }) => {
      if (!mesh.current) return;
      const u = (mesh.current.material as ShaderMaterial).uniforms;
      u.uTime.value = clock.getElapsedTime();
      u.uOpacity.value = 0.1 * (weather?.fog ?? opacity);
      if (weather) u.uColor.value.set(tintForWeather(skyColor, weather));
      mesh.current.visible = u.uOpacity.value > 0 || !warmed.current;
      warmed.current = true;
   });

   return <instancedMesh ref={mesh} args={[geometry, material, MAX_PATCHES]} count={count} frustumCulled={false} renderOrder={4} raycast={() => null} />;
}

export default function Mist(props: ComponentProps<typeof MistContent>) {
   const debug = useCanvasDebug();
   return debugEffectEnabled(debug, "mist") ? <MistContent {...props} /> : null;
}
