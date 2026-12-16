import type { SmoothedWeather } from "../weather/useWeatherTransition";
import type { ComponentProps } from "react";
import { useCanvasDebug, debugEffectEnabled } from "../../development/debug/debugOptions";
//* @type Component
//* @context Canvas
//* @utility Depth-aware drifting ground haze following a sampled terrain height field.

import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { BlendFunction, Effect, EffectAttribute, ShaderPass } from "postprocessing";
import { Color, DataTexture, FloatType, HalfFloatType, Matrix4, NearestFilter, RGBAFormat, ShaderMaterial, Uniform, Vector2, Vector4, WebGLRenderTarget } from "three";
import type { Scenario } from "../../data/scenarioSchema";
import { sceneBounds } from "../../scene/terrain/sceneBounds";
import { scenarioSurface } from "../../scene/terrain/terrainSurface";
import { TILE_SIZE } from "../../scene/terrain/terrain.types";
import { windDirection, windTravel } from "../weather/wind";

const shader = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uSceneDepth;
uniform sampler2D uTerrain;
uniform vec4 uBounds;
uniform mat4 uProjectionInverse;
uniform mat4 uCameraWorld;
uniform vec2 uDrift;
uniform float uAmount;

float dustHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float dustNoise(vec2 p) {
   vec2 i = floor(p), f = fract(p);
   vec2 a = f * f * (3.0 - 2.0 * f);
   return mix(mix(dustHash(i), dustHash(i + vec2(1, 0)), a.x),
      mix(dustHash(i + vec2(0, 1)), dustHash(i + vec2(1, 1)), a.x), a.y);
}
void main() {
   vec2 uv = vUv;
   float depth = texture2D(uSceneDepth, uv).r;
   // Store view-space depth alongside density for edge reconstruction.
   vec4 projected = uProjectionInverse * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
   float viewDepth = -projected.z / projected.w;
   gl_FragColor = vec4(0.0, viewDepth, 0.0, 1.0);
   if (depth >= 0.9999 || uAmount <= 0.001) return;
   vec3 world = (uCameraWorld * vec4(projected.xyz / projected.w, 1.0)).xyz;
   // Orthographic view rays are parallel; integrate only in front of the visible surface.
   vec3 towardCamera = normalize(uCameraWorld[2].xyz);
   float density = 0.0;
   for (int i = 0; i < 6; i++) {
      vec3 p = world + towardCamera * ((float(i) + 0.5) * 0.5);
      vec2 local = (p.xz - uBounds.xy) / uBounds.zw;
      if (any(lessThan(local, vec2(0))) || any(greaterThan(local, vec2(1)))) continue;
      vec4 ground = texture2D(uTerrain, local);
      float height = p.y - ground.r;
      // Outside the layer (or above water or missing ground), the original weight is zero.
      if (ground.a == 0.0 || height <= -0.02 || height >= 0.85) continue;
      float edge = min(min(local.x, local.y), min(1.0 - local.x, 1.0 - local.y));
      float layer = smoothstep(-0.02, 0.08, height) * (1.0 - smoothstep(0.12, 0.85, height));
      float clouds = mix(0.35, 1.0, dustNoise(p.xz * 0.6 - uDrift));
      density += layer * clouds * ground.a * smoothstep(0.0, 0.035, edge) * 0.5;
   }
   float alpha = min(0.16, 1.0 - exp(-density * uAmount * 0.24));
   gl_FragColor = vec4(alpha, viewDepth, 0.0, 1.0);
}
`;


const compositeShader = /* glsl */ `
uniform float uAmount;
uniform sampler2D uDust;
uniform vec2 uDustTexel;
uniform vec3 uTint;
uniform mat4 uProjectionInverse;
void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
   outputColor = inputColor;
   if (depth >= 0.9999 || uAmount <= 0.001) return;
   vec4 view = uProjectionInverse * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
   float viewDepth = -view.z / view.w;
   vec2 grid = uv / uDustTexel - 0.5;
   vec2 base = (floor(grid) + 0.5) * uDustTexel;
   vec2 f = fract(grid);
   float alpha = 0.0, total = 0.0;
   for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
      vec2 offset = vec2(float(x), float(y));
      vec2 sampleValue = texture2D(uDust, base + offset * uDustTexel).rg;
      vec2 bilinear = mix(1.0 - f, f, offset);
      float weight = bilinear.x * bilinear.y * exp(-abs(sampleValue.g - viewDepth) * 8.0);
      alpha += sampleValue.r * weight;
      total += weight;
   }
   alpha /= max(total, 0.0001);
   outputColor = vec4(mix(inputColor.rgb, uTint, alpha), inputColor.a);
}
`;

function GroundDustContent({ scene, amount, wind, daylight, weather }: { scene: Scenario; amount: number; wind: number; daylight: number; weather?: SmoothedWeather }) {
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
      const target = new WebGLRenderTarget(1, 1, {
         type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false,
      });
      const projection = new Uniform(new Matrix4());
      const densityAmount = new Uniform(0);
      const material = new ShaderMaterial({
         vertexShader: "varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }",
         fragmentShader: shader, depthTest: false, depthWrite: false,
         uniforms: {
            uSceneDepth: new Uniform(null), uTerrain: new Uniform(field.texture), uBounds: new Uniform(field.bounds),
            uProjectionInverse: projection, uCameraWorld: new Uniform(new Matrix4()),
            uDrift: new Uniform(new Vector2()), uAmount: densityAmount,
         },
      });
      const pass = new ShaderPass(material);
      const result = new Effect("GroundDust", compositeShader, {
         blendFunction: BlendFunction.NORMAL, attributes: EffectAttribute.DEPTH,
         uniforms: new Map<string, Uniform>([
            ["uDust", new Uniform(target.texture)], ["uDustTexel", new Uniform(new Vector2(1, 1))],
            ["uTint", new Uniform(new Color())], ["uProjectionInverse", projection],
            ["uAmount", densityAmount],
         ]),
      });
      result.setDepthTexture = (texture) => { material.uniforms.uSceneDepth.value = texture; };
      result.setSize = (width, height) => {
         const w = Math.max(1, Math.ceil(width / 2)), h = Math.max(1, Math.ceil(height / 2));
         target.setSize(w, h);
         result.uniforms.get("uDustTexel")!.value.set(1 / w, 1 / h);
      };
      const dispose = result.dispose.bind(result);
      result.dispose = () => { target.dispose(); pass.dispose(); dispose(); };
      const [windX, windZ] = windDirection(seed ?? 1);
      let time = 0;
      result.update = (renderer, buffer, delta = 0) => {
         time += delta;
         result.uniforms.get("uProjectionInverse")!.value.copy(camera.projectionMatrixInverse);
         material.uniforms.uCameraWorld.value.copy(camera.matrixWorld);
         const travel = windTravel(time, wind) * 0.025 + time * 0.012;
         material.uniforms.uDrift.value.set(windX * travel, windZ * travel);
         if (densityAmount.value > 0.001) pass.render(renderer, buffer, target);
      };
      return result;
   }, [camera, field, seed, wind]);
   useEffect(() => () => effect.dispose(), [effect]);
   useEffect(() => {
      effect.uniforms.get("uAmount")!.value = amount;
      effect.uniforms.get("uTint")!.value.set("#c7bca4").multiplyScalar(0.12 + 0.88 * daylight);
   }, [effect, amount, daylight]);
   useFrame(() => {
      effect.uniforms.get("uAmount")!.value = amount * (1 - (weather?.rainAmount ?? 0));
      effect.uniforms.get("uTint")!.value.set("#c7bca4").multiplyScalar(0.12 + 0.88 * daylight * (weather?.sunlight ?? 1));
   });
   return <primitive object={effect} dispose={null} />;
}

export default function GroundDust(props: ComponentProps<typeof GroundDustContent>) {
   const debug = useCanvasDebug();
   return debugEffectEnabled(debug, "groundDust") ? <GroundDustContent {...props} /> : null;
}
