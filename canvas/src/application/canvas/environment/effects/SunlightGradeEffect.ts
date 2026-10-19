//* @type Helper
//* @context Canvas
//* @utility Post-processing shader: wind-drifted dappled sunlight, warm sun light leak and a soft color grade, reconstructed in world space from depth.

import { BlendFunction, Effect, EffectAttribute } from "postprocessing";
import { Camera, Color, Matrix4, Uniform, Vector2, Vector3, type WebGLRenderer, type WebGLRenderTarget } from "three";

const fragmentShader = /* glsl */ `
uniform float uStrength;
uniform float uDaylight;
uniform vec2 uDrift;
uniform vec2 uSunScreen;
uniform vec3 uSunColor;
uniform mat4 uProjectionInverse;
uniform mat4 uCameraWorld;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
   vec2 i = floor(p), f = fract(p);
   vec2 u = f * f * (3.0 - 2.0 * f);
   return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.07 + 3.1) * 0.3 + noise(p * 4.13 + 7.7) * 0.15; }

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
   vec3 color = inputColor.rgb;
   float s = uStrength;
   float sun = uDaylight * s;
   if (depth < 0.9999) {
      vec4 view = uProjectionInverse * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
      vec3 world = (uCameraWorld * vec4(view.xyz / view.w, 1.0)).xyz;
      // Large slow cloud shadows plus small canopy dapples, both carried by the wind.
      float clouds = smoothstep(0.38, 0.72, fbm(world.xz * 0.045 - uDrift * 0.045));
      float dapples = smoothstep(0.45, 0.68, fbm(world.xz * 0.42 - uDrift * 0.16));
      float light = mix(0.84, 1.04, clouds) * mix(0.94, 1.06, dapples);
      color *= mix(1.0, light, sun);
   }
   // Deepen bright lime foliage toward a richer, natural green.
   float foliage = smoothstep(0.2, 0.6, (color.g - color.b) / max(color.g, 1e-4)) * step(color.r, color.g * 1.05);
   color = mix(color, color * vec3(0.88, 0.96, 0.84), foliage * s * uDaylight);
   float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
   // Warm highlights and slightly cool shadows, then a little extra saturation.
   vec3 tone = mix(vec3(0.94, 0.96, 1.08), vec3(1.09, 1.025, 0.93), smoothstep(0.08, 0.65, luma));
   color *= mix(vec3(1.0), tone, s * mix(0.4, 1.0, uDaylight));
   color = mix(vec3(luma), color, 1.0 + 0.16 * s);
   vec2 aspect = vec2(1.0, 0.6);
   float leak = pow(clamp(1.0 - length((uv - uSunScreen) * aspect) / 1.25, 0.0, 1.0), 2.4);
   color += uSunColor * leak * 0.065 * sun * (1.0 - smoothstep(0.45, 1.0, luma));
   outputColor = vec4(max(color, 0.0), inputColor.a);
}
`;

export class SunlightGradeEffect extends Effect {
   private readonly camera: Camera;
   private readonly sunDirection = new Vector3(0, 1, 0);
   private readonly projected = new Vector3();

   constructor(camera: Camera) {
      super("SunlightGradeEffect", fragmentShader, {
         blendFunction: BlendFunction.NORMAL,
         attributes: EffectAttribute.DEPTH,
         uniforms: new Map<string, Uniform>([
            ["uStrength", new Uniform(0.6)], ["uDaylight", new Uniform(1)], ["uDrift", new Uniform(new Vector2())],
            ["uSunScreen", new Uniform(new Vector2(0.1, 0.95))], ["uSunColor", new Uniform(new Color("#ffd9a0"))],
            ["uProjectionInverse", new Uniform(new Matrix4())], ["uCameraWorld", new Uniform(new Matrix4())],
         ]),
      });
      this.camera = camera;
   }

   setSettings({ strength, daylight, sunColor, sunDirection }: { strength: number; daylight: number; sunColor: string; sunDirection: [number, number, number] }) {
      this.uniforms.get("uStrength")!.value = strength;
      this.uniforms.get("uDaylight")!.value = daylight;
      (this.uniforms.get("uSunColor")!.value as Color).set(sunColor);
      this.sunDirection.set(...sunDirection).normalize();
   }

   setDrift(x: number, z: number) {
      (this.uniforms.get("uDrift")!.value as Vector2).set(x, z);
   }

   update(_renderer: WebGLRenderer, _inputBuffer: WebGLRenderTarget, _deltaTime?: number) {
      this.uniforms.get("uProjectionInverse")!.value.copy(this.camera.projectionMatrixInverse);
      this.uniforms.get("uCameraWorld")!.value.copy(this.camera.matrixWorld);
      // The sun direction seen from the camera places the light leak near the matching screen edge.
      this.projected.copy(this.sunDirection).transformDirection(this.camera.matrixWorldInverse);
      const length = Math.hypot(this.projected.x, this.projected.y) || 1;
      (this.uniforms.get("uSunScreen")!.value as Vector2).set(0.5 + (this.projected.x / length) * 0.62, 0.5 + (this.projected.y / length) * 0.62);
   }
}
