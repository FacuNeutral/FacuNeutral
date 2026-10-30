//* @type Helper
//* @context Canvas
//* @utility Post-processing shader: wind-drifted dappled sunlight, warm sun light leak and a soft color grade, reconstructed in world space from depth.

import { BlendFunction, Effect, EffectAttribute } from "postprocessing";
import { Camera, Color, DataTexture, LinearFilter, Matrix4, RedFormat, RepeatWrapping, Uniform, Vector2, Vector3, type WebGLRenderer, type WebGLRenderTarget } from "three";

/** Bake the three noise octaves once; runtime clouds and dapples each use one
 * lookup. The central field matches the original noise; blended outer borders
 * make wind drift repeat seamlessly over a period larger than the farm. */
function createNoiseTexture() {
   const lattice = new Uint8Array(256 * 256);
   for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      const hash = Math.sin((x - 128) * 127.1 + (y - 128) * 311.7) * 43758.5453;
      lattice[y * 256 + x] = Math.round((hash - Math.floor(hash)) * 255);
   }
   const smooth = (v: number) => v * v * (3 - 2 * v);
   const noise = (x: number, y: number) => {
      const ix = Math.floor(x), iy = Math.floor(y), u = smooth(x - ix), v = smooth(y - iy);
      const a = lattice[((iy + 128) & 255) * 256 + ((ix + 128) & 255)];
      const b = lattice[((iy + 128) & 255) * 256 + ((ix + 129) & 255)];
      const c = lattice[((iy + 129) & 255) * 256 + ((ix + 128) & 255)];
      const d = lattice[((iy + 129) & 255) * 256 + ((ix + 129) & 255)];
      return ((a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v) / 255;
   };
   const fbm = (x: number, y: number) => noise(x, y) * 0.55
      + noise(x * 2.07 + 3.1, y * 2.07 + 3.1) * 0.3
      + noise(x * 4.13 + 7.7, y * 4.13 + 7.7) * 0.15;
   const tileableRow = (x: number, y: number) => {
      const value = fbm(x, y);
      const blend = smooth(Math.max(0, (Math.abs(x) - 24) / 8)) * 0.5;
      return blend === 0 ? value : value * (1 - blend) + fbm(x - Math.sign(x) * 64, y) * blend;
   };
   const size = 512, data = new Uint8Array(size * size);
   for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const px = (x + 0.5) * 64 / size - 32, py = (y + 0.5) * 64 / size - 32;
      const value = tileableRow(px, py);
      const blend = smooth(Math.max(0, (Math.abs(py) - 24) / 8)) * 0.5;
      data[y * size + x] = Math.round(255 * (blend === 0 ? value
         : value * (1 - blend) + tileableRow(px, py - Math.sign(py) * 64) * blend));
   }
   const texture = new DataTexture(data, size, size, RedFormat);
   texture.wrapS = texture.wrapT = RepeatWrapping;
   texture.minFilter = texture.magFilter = LinearFilter;
   texture.generateMipmaps = false;
   texture.needsUpdate = true;
   return texture;
}

const fragmentShader = /* glsl */ `
uniform float uStrength;
uniform float uDaylight;
uniform vec2 uDrift;
uniform vec2 uSunScreen;
uniform vec3 uSunColor;
uniform mat4 uWorldFromClip;
uniform sampler2D uNoise;

float fbm(vec2 p) { return texture2D(uNoise, (p + 32.0) / 64.0).r; }

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
   vec3 color = inputColor.rgb;
   float s = uStrength;
   float sun = uDaylight * s;
   if (depth < 0.9999) {
      vec4 position = uWorldFromClip * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
      vec3 world = position.xyz / position.w;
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
            ["uWorldFromClip", new Uniform(new Matrix4())],
            ["uNoise", new Uniform(createNoiseTexture())],
         ]),
      });
      this.camera = camera;
   }

   dispose() {
      this.uniforms.get("uNoise")!.value.dispose();
      super.dispose();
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
      // Combine once per frame instead of multiplying two matrices per pixel.
      this.uniforms.get("uWorldFromClip")!.value.multiplyMatrices(this.camera.matrixWorld, this.camera.projectionMatrixInverse);
      // The sun direction seen from the camera places the light leak near the matching screen edge.
      this.projected.copy(this.sunDirection).transformDirection(this.camera.matrixWorldInverse);
      const length = Math.hypot(this.projected.x, this.projected.y) || 1;
      (this.uniforms.get("uSunScreen")!.value as Vector2).set(0.5 + (this.projected.x / length) * 0.62, 0.5 + (this.projected.y / length) * 0.62);
   }
}
