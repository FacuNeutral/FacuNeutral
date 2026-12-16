import type { SmoothedWeather } from "../weather/useWeatherTransition";
import type { ComponentProps } from "react";
import { useCanvasDebug, debugEffectEnabled } from "../../development/debug/debugOptions";
//* @type Component
//* @context Canvas
//* @utility Instanced rain streaks in one draw call; falling and slant run in the vertex shader.

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, DoubleSide, InstancedBufferAttribute, InstancedMesh, PlaneGeometry, ShaderMaterial, Vector3 } from "three";
import { TILE_SIZE } from "../../scene/terrain/terrain.types";

export const MAX_RAIN_DROPS = 3000;
/** Drops per square world unit. */
const DENSITY = 1.1;
const HEIGHT = 9;

export interface RainProps {
   weather?: SmoothedWeather;
   tiles: number;
   seed?: number;
   /** Wind slider value in [0, 1]; slants the drops. */
   wind?: number;
   /** 0–1 fade used while rain starts or stops. */
   amount?: number;
   /** Share of the full drop count; 1/3 gives a light drizzle. */
   density?: number;
}

const vertexShader = /* glsl */ `
uniform float uTime;
uniform vec3 uBoxMin;
uniform vec3 uBoxSize;
uniform float uSlant;
attribute vec4 aSeed;
varying float vAlpha;
varying vec2 vUv;
void main() {
   float speed = 9.0 + 4.0 * aSeed.w;
   float fall = mod(aSeed.z * uBoxSize.y - uTime * speed, uBoxSize.y);
   vec3 center = vec3(uBoxMin.x + aSeed.x * uBoxSize.x, uBoxMin.y + fall, uBoxMin.z + aSeed.y * uBoxSize.z);
   center.x += (uBoxSize.y - fall) * uSlant;
   vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
   vec3 along = normalize(vec3(-uSlant, 1.0, 0.0));
   vec3 offset = right * position.x * 0.018 + along * position.y * (0.5 + 0.35 * aSeed.w);
   vAlpha = smoothstep(0.0, 0.6, fall) * smoothstep(uBoxSize.y, uBoxSize.y - 0.8, fall);
   vUv = uv;
   gl_Position = projectionMatrix * viewMatrix * vec4(center + offset, 1.0);
}
`;

const fragmentShader = /* glsl */ `
uniform vec3 uColor;
uniform float uAmount;
varying float vAlpha;
varying vec2 vUv;
void main() {
   float across = 1.0 - abs(vUv.x * 2.0 - 1.0);
   float along = smoothstep(0.0, 0.35, vUv.y) * (1.0 - smoothstep(0.6, 1.0, vUv.y));
   float alpha = across * along * vAlpha * 0.4 * uAmount;
   if (alpha < 0.01) discard;
   gl_FragColor = vec4(uColor, alpha);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
}
`;

function seededRandom(seed: number) {
   let state = (Math.floor(seed) % 2147483646) + 1;
   return () => ((state = (state * 16807) % 2147483647) - 1) / 2147483646;
}

function RainContent({ tiles, seed = 1, wind = 0.3, amount = 1, density = 1, weather }: RainProps) {
   const mesh = useRef<InstancedMesh>(null);
   const warmed = useRef(false);
   const geometry = useMemo(() => {
      const plane = new PlaneGeometry(1, 1);
      const random = seededRandom(seed * 104729 + 7);
      const data = new Float32Array(MAX_RAIN_DROPS * 4).map(() => random());
      plane.setAttribute("aSeed", new InstancedBufferAttribute(data, 4));
      return plane;
   }, [seed]);
   const material = useMemo(() => new ShaderMaterial({
      vertexShader, fragmentShader, transparent: true, depthWrite: false, side: DoubleSide,
      uniforms: { uTime: { value: 0 }, uBoxMin: { value: new Vector3() }, uBoxSize: { value: new Vector3() }, uSlant: { value: 0 }, uAmount: { value: 0 }, uColor: { value: new Color("#cfe0f2") } },
   }), []);
   useEffect(() => () => geometry.dispose(), [geometry]);
   useEffect(() => () => material.dispose(), [material]);

   const size = tiles * TILE_SIZE;
   const count = Math.min(MAX_RAIN_DROPS, Math.round(DENSITY * density * size * size));
   useEffect(() => {
      if (!mesh.current) return;
      const u = (mesh.current.material as ShaderMaterial).uniforms, start = -Math.floor(tiles / 2) * TILE_SIZE - TILE_SIZE / 2;
      u.uBoxMin.value.set(start, 0, start);
      u.uBoxSize.value.set(size, HEIGHT, size);
      u.uSlant.value = 0.08 + 0.12 * wind;
      mesh.current.count = count;
   }, [tiles, size, wind, count]);

   useFrame(({ clock }) => {
      if (!mesh.current) return;
      const u = (mesh.current.material as ShaderMaterial).uniforms;
      u.uTime.value = clock.getElapsedTime();
      u.uAmount.value = weather?.rainAmount ?? amount;
      mesh.current.count = Math.min(MAX_RAIN_DROPS, Math.round(DENSITY * (weather?.rainDensity ?? density) * size * size));
      mesh.current.visible = u.uAmount.value > 0 || !warmed.current;
      warmed.current = true;
   });

   return <instancedMesh ref={mesh} args={[geometry, material, MAX_RAIN_DROPS]} count={count} frustumCulled={false} renderOrder={3} raycast={() => null} />;
}



export default function Rain(props: ComponentProps<typeof RainContent>) {
   const debug = useCanvasDebug();
   return debugEffectEnabled(debug, "rain") ? <RainContent {...props} /> : null;
}
