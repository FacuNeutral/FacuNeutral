//* @type Component
//* @context Canvas
//* @utility Depth-aware drifting ground haze following a sampled terrain height field.

import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import { BlendFunction, Effect, EffectAttribute } from "postprocessing";
import { Color, DataTexture, FloatType, Matrix4, RGBAFormat, Uniform, Vector2, Vector4 } from "three";
import type { Scenario } from "../../data/scenarioSchema";
import { sceneBounds } from "../../scene/terrain/sceneBounds";
import { scenarioSurface } from "../../scene/terrain/terrainSurface";
import { TILE_SIZE } from "../../scene/terrain/terrain.types";
import { windDirection, windTravel } from "../weather/wind";

const shader = /* glsl */ `
uniform sampler2D uTerrain;
uniform vec4 uBounds;
uniform mat4 uProjectionInverse;
uniform mat4 uCameraWorld;
uniform vec2 uDrift;
uniform vec3 uTint;
uniform float uAmount;

float dustHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float dustNoise(vec2 p) {
   vec2 i = floor(p), f = fract(p);
   vec2 a = f * f * (3.0 - 2.0 * f);
   return mix(mix(dustHash(i), dustHash(i + vec2(1, 0)), a.x),
      mix(dustHash(i + vec2(0, 1)), dustHash(i + vec2(1, 1)), a.x), a.y);
}
void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
   outputColor = inputColor;
   if (depth >= 0.9999) return;
   vec4 view = uProjectionInverse * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
   vec3 world = (uCameraWorld * vec4(view.xyz / view.w, 1.0)).xyz;
   // Orthographic view rays are parallel; integrate only in front of the visible surface.
   vec3 towardCamera = normalize(uCameraWorld[2].xyz);
   float density = 0.0;
   for (int i = 0; i < 12; i++) {
      vec3 p = world + towardCamera * ((float(i) + 0.5) * 0.25);
      vec2 local = (p.xz - uBounds.xy) / uBounds.zw;
      if (any(lessThan(local, vec2(0))) || any(greaterThan(local, vec2(1)))) continue;
      vec4 ground = texture2D(uTerrain, local);
      float height = p.y - ground.r;
      float edge = min(min(local.x, local.y), min(1.0 - local.x, 1.0 - local.y));
      float layer = smoothstep(-0.02, 0.08, height) * (1.0 - smoothstep(0.12, 0.85, height));
      float clouds = mix(0.35, 1.0, dustNoise(p.xz * 0.6 - uDrift));
      density += layer * clouds * ground.a * smoothstep(0.0, 0.035, edge) * 0.25;
   }
   float alpha = min(0.16, 1.0 - exp(-density * uAmount * 0.24));
   outputColor = vec4(mix(inputColor.rgb, uTint, alpha), inputColor.a);
}
`;

export default function GroundDust({ scene, amount, wind, daylight }: { scene: Scenario; amount: number; wind: number; daylight: number }) {
   const camera = useThree(s => s.camera);
   const { tiles, bounds, terrainCells, relief, seed, terrainStyle, undulation } = scene;
   const field = useMemo(() => {
      const terrain = { tiles, bounds, terrainCells, relief, seed, terrainStyle, undulation } as Scenario;
      const b = sceneBounds(terrain);
      const width = (b.maxX - b.minX + 1) * 4, height = (b.maxZ - b.minZ + 1) * 4;
      const x = (b.minX - 0.5) * TILE_SIZE, z = (b.minZ - 0.5) * TILE_SIZE;
      const data = new Float32Array(width * height * 4);
      for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
         const surface = scenarioSurface(terrain, x + (i + 0.5) * TILE_SIZE / 4, z + (j + 0.5) * TILE_SIZE / 4);
         const offset = (j * width + i) * 4;
         data[offset] = surface.height;
         data[offset + 3] = surface.supportsObjects ? 1 : 0;
      }
      const texture = new DataTexture(data, width, height, RGBAFormat, FloatType);
      texture.needsUpdate = true;
      return { texture, bounds: new Vector4(x, z, width * TILE_SIZE / 4, height * TILE_SIZE / 4) };
   }, [tiles, bounds, terrainCells, relief, seed, terrainStyle, undulation]);
   useEffect(() => () => field.texture.dispose(), [field]);
   const effect = useMemo(() => {
      const result = new Effect("GroundDust", shader, {
         blendFunction: BlendFunction.NORMAL, attributes: EffectAttribute.DEPTH,
         uniforms: new Map<string, Uniform>([
            ["uTerrain", new Uniform(field.texture)], ["uBounds", new Uniform(field.bounds)],
            ["uProjectionInverse", new Uniform(new Matrix4())], ["uCameraWorld", new Uniform(new Matrix4())],
            ["uDrift", new Uniform(new Vector2())], ["uTint", new Uniform(new Color())], ["uAmount", new Uniform(0)],
         ]),
      });
      let time = 0;
      result.update = (_renderer, _buffer, delta = 0) => {
         time += delta;
         result.uniforms.get("uProjectionInverse")!.value.copy(camera.projectionMatrixInverse);
         result.uniforms.get("uCameraWorld")!.value.copy(camera.matrixWorld);
         const direction = windDirection(seed ?? 1);
         const travel = windTravel(time, wind) * 0.025 + time * 0.012;
         result.uniforms.get("uDrift")!.value.set(direction[0] * travel, direction[1] * travel);
      };
      return result;
   }, [camera, field, seed, wind]);
   useEffect(() => () => effect.dispose(), [effect]);
   useEffect(() => {
      effect.uniforms.get("uAmount")!.value = amount;
      effect.uniforms.get("uTint")!.value.set("#c7bca4").multiplyScalar(0.12 + 0.88 * daylight);
   }, [effect, amount, daylight]);
   return <primitive object={effect} dispose={null} />;
}
