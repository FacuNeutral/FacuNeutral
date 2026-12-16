import type { ComponentProps } from "react";
import { useCanvasDebug, debugEffectEnabled } from "../../development/debug/debugOptions";
//* @type Component
//* @context Canvas
//* @utility Wind-blown leaves, straw, grass, dust and pollen in one instanced draw call; motion, tumbling and gusts run in the vertex shader.

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, DoubleSide, InstancedBufferAttribute, InstancedMesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3 } from "three";
import { TILE_SIZE } from "../../scene/terrain/terrain.types";
import { resolveTimeOfDay } from "../lighting/timeOfDay";
import { GUST_GLSL, windDirection, windTravel } from "../weather/wind";
import { createWindParticleAttributes, MAX_WIND_PARTICLES, windParticleCount } from "./windParticlePresets";

export interface WindParticlesProps {
   tiles: number;
   hour: number;
   /** 0–1 share of the maximum density. */
   amount: number;
   /** 0–1 wind speed and gust strength. */
   wind: number;
   /** Multiplier for the tumbling speed of leaves, straw and grass (1 = original speed). */
   spin?: number;
   seed?: number;
   lighting?: { ambient: number; sun: number; color: string };
}

const vertexShader = /* glsl */ `
uniform float uTime;
uniform float uTravel;
uniform float uWind;
uniform float uSpin;
uniform vec2 uDir;
uniform vec3 uBoxMin;
uniform vec3 uBoxSize;
uniform vec3 uSunDir;
attribute vec4 aSeed;
attribute vec4 aShape;
attribute vec4 aMotion;
attribute vec3 aAxis;
attribute vec3 aColor;
varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying float vKind;
varying float vLight;
${GUST_GLSL}
mat3 rotateAxis(vec3 axis, float angle) {
   float s = sin(angle), c = cos(angle), o = 1.0 - c;
   return mat3(
      o * axis.x * axis.x + c, o * axis.x * axis.y + axis.z * s, o * axis.z * axis.x - axis.y * s,
      o * axis.x * axis.y - axis.z * s, o * axis.y * axis.y + c, o * axis.y * axis.z + axis.x * s,
      o * axis.z * axis.x + axis.y * s, o * axis.y * axis.z - axis.x * s, o * axis.z * axis.z + c);
}
void main() {
   float kind = aShape.x;
   float phase = aSeed.w * 6.2832;
   vec2 perp = vec2(-uDir.y, uDir.x);
   float sway = sin(uTime * (0.35 + 0.3 * aMotion.x) + phase) + 0.4 * sin(uTime * 1.3 + phase * 3.0);
   vec2 drift = uDir * uTravel * aMotion.x + perp * sway * (0.2 + 0.8 * uWind);
   vec2 local = mod(aSeed.xy * uBoxSize.xz + drift, uBoxSize.xz);
   vec2 xz = uBoxMin.xz + local;
   // Gusts travel across the field as a wave, lifting debris as they pass.
   float gust = gustAt(uTime - dot(xz, uDir) / 5.0) * 0.5 + 0.5;
   float lift = 0.55 + aMotion.w * gust * (0.2 + 0.8 * uWind);
   float flutter = sin(uTime * (0.9 + aMotion.x) + phase * 2.0) * aMotion.z * (0.35 + uWind);
   float y = max(uBoxMin.y + 0.03, uBoxMin.y + aSeed.z * lift + flutter);
   vec3 center = vec3(xz.x, y, xz.y);
   vec3 offset;
   if (kind > 2.5) {
      vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
      vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
      offset = (position.x * right + position.y * up) * aShape.y;
      vLight = 0.85;
   } else {
      float angle = phase + uTime * aMotion.y * uSpin * (0.35 + uWind + gust * 0.6);
      mat3 rotation = rotateAxis(aAxis, angle);
      offset = rotation * vec3(position.x * aShape.y, position.y * aShape.z, 0.0);
      // Tumbling quads catch the sun only when facing it, which reads as a shimmer.
      vLight = abs(dot(rotation * vec3(0.0, 0.0, 1.0), uSunDir));
   }
   float edge = min(min(local.x, uBoxSize.x - local.x), min(local.y, uBoxSize.z - local.y));
   vAlpha = aShape.w * smoothstep(0.0, 1.2, edge);
   vUv = uv;
   vColor = aColor;
   vKind = kind;
   gl_Position = projectionMatrix * viewMatrix * vec4(center + offset, 1.0);
}
`;

const fragmentShader = /* glsl */ `
uniform vec3 uAmbient;
uniform vec3 uSunColor;
varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying float vKind;
varying float vLight;
void main() {
   vec2 p = vUv * 2.0 - 1.0;
   vec3 color = vColor;
   float alpha;
   if (vKind < 0.5) {
      float width = 0.95 * (1.0 - p.y * p.y);
      alpha = 1.0 - smoothstep(width - 0.15, width, abs(p.x));
      color *= 1.0 - 0.22 * (1.0 - smoothstep(0.0, 0.09, abs(p.x)));
   } else if (vKind < 1.5) {
      alpha = (1.0 - smoothstep(0.7, 1.0, abs(p.x))) * (1.0 - smoothstep(0.88, 1.0, abs(p.y)));
      color *= 0.88 + 0.12 * sin(p.y * 11.0);
   } else if (vKind < 2.5) {
      float width = 0.9 * (0.5 - p.y * 0.5);
      alpha = 1.0 - smoothstep(width - 0.18, width, abs(p.x + 0.2 * p.y * p.y));
      color *= 0.85 + 0.2 * (p.y * 0.5 + 0.5);
   } else {
      float d = length(p);
      alpha = vKind < 3.5 ? pow(1.0 - smoothstep(0.0, 1.0, d), 1.6) : pow(1.0 - smoothstep(0.1, 1.0, d), 2.2);
   }
   alpha *= vAlpha;
   if (alpha < 0.01) discard;
   vec3 lit = color * (uAmbient + uSunColor * vLight);
   if (vKind > 3.5) lit += color * uSunColor * 0.35;
   gl_FragColor = vec4(lit, alpha);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
}
`;

function WindParticlesContent({ tiles, hour, amount, wind, spin = 0.2, seed = 1, lighting }: WindParticlesProps) {
   const mesh = useRef<InstancedMesh>(null);
   const geometry = useMemo(() => {
      const plane = new PlaneGeometry(1, 1);
      const data = createWindParticleAttributes(MAX_WIND_PARTICLES, seed);
      plane.setAttribute("aSeed", new InstancedBufferAttribute(data.seed, 4));
      plane.setAttribute("aShape", new InstancedBufferAttribute(data.shape, 4));
      plane.setAttribute("aMotion", new InstancedBufferAttribute(data.motion, 4));
      plane.setAttribute("aAxis", new InstancedBufferAttribute(data.axis, 3));
      plane.setAttribute("aColor", new InstancedBufferAttribute(data.color, 3));
      return plane;
   }, [seed]);
   const material = useMemo(() => new ShaderMaterial({
      vertexShader, fragmentShader, transparent: true, depthWrite: false, side: DoubleSide,
      uniforms: {
         uTime: { value: 0 }, uTravel: { value: 0 }, uWind: { value: 0 }, uSpin: { value: 0.2 }, uDir: { value: new Vector2(1, 0) },
         uBoxMin: { value: new Vector3() }, uBoxSize: { value: new Vector3() }, uSunDir: { value: new Vector3(0, 1, 0) },
         uAmbient: { value: new Color() }, uSunColor: { value: new Color() },
      },
   }), []);
   useEffect(() => () => geometry.dispose(), [geometry]);
   useEffect(() => () => material.dispose(), [material]);

   const size = tiles * TILE_SIZE;
   const count = windParticleCount(amount, size * size);
   useLayoutEffect(() => {
      if (!mesh.current) return;
      const u = (mesh.current.material as ShaderMaterial).uniforms, start = -Math.floor(tiles / 2) * TILE_SIZE - TILE_SIZE / 2;
      const preset = resolveTimeOfDay(hour);
      u.uWind.value = wind;
      u.uSpin.value = spin;
      u.uDir.value.set(...windDirection(seed));
      u.uBoxMin.value.set(start, 0, start);
      u.uBoxSize.value.set(size, 3, size);
      u.uSunDir.value.set(...preset.sun.position).normalize();
      u.uAmbient.value.set(preset.hemisphere.sky).multiplyScalar(preset.hemisphere.intensity * 0.5 * (lighting?.ambient ?? 1));
      u.uSunColor.value.set(lighting?.color ?? preset.sun.color).multiplyScalar(preset.sun.intensity * 0.22 * (lighting?.sun ?? 1));
      mesh.current.count = count;
   }, [material, geometry, tiles, size, hour, wind, spin, seed, count, lighting?.ambient, lighting?.sun, lighting?.color]);

   useFrame(({ clock }) => {
      if (!mesh.current) return;
      const u = (mesh.current.material as ShaderMaterial).uniforms, t = clock.getElapsedTime();
      u.uTime.value = t;
      u.uTravel.value = windTravel(t, wind);
   });

   return <instancedMesh ref={mesh} args={[geometry, material, MAX_WIND_PARTICLES]} count={count} frustumCulled={false} renderOrder={2} raycast={() => null} />;
}

export default function WindParticles(props: ComponentProps<typeof WindParticlesContent>) {
   const debug = useCanvasDebug();
   return debugEffectEnabled(debug, "particles") ? <WindParticlesContent {...props} /> : null;
}
