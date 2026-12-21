import * as THREE from "three";
import { loadSolid, solidFragment, solidVertex } from "./solid";
import depthUrl from "../assets/bg/depth.bin?url";

export type Settings = {
   binary: boolean;
   animateBits: boolean;
   original: boolean;
   tint: string;
   size: number;
   density: number;
   yaw: number;
   pitch: number;
};

// Order each projected grid by a 4x4 Bayer matrix so lower counts retain the silhouette.
const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function sampleRank(samples: Float32Array, offset: number) {
   const nx = Math.abs(samples[offset + 3]);
   const ny = Math.abs(samples[offset + 4]);
   const nz = Math.abs(samples[offset + 5]);
   const axis = nx >= ny && nx >= nz ? 0 : ny >= nz ? 1 : 2;
   // Match the four-unit spacing in bakeDepth.mjs.
   const column = Math.floor(samples[offset + (axis + 1) % 3] / 4) & 3;
   const row = Math.floor(samples[offset + (axis + 2) % 3] / 4) & 3;
   return bayer[row * 4 + column];
}

export function portraitSurface(buffer: ArrayBuffer) {
   const [vertexLength, indexLength] = new Uint32Array(buffer, 0, 2);
   const indexOffset = 8 + vertexLength * 4;
   const mesh = new THREE.BufferGeometry();
   mesh.setAttribute("position", new THREE.BufferAttribute(new Float32Array(buffer, 8, vertexLength), 3));
   mesh.setIndex(new THREE.BufferAttribute(new Uint16Array(buffer, indexOffset, indexLength), 1));

   const samples = new Float32Array(buffer, indexOffset + indexLength * 2);
   return { mesh, samples };
}

function createGeometry(images: HTMLImageElement[], buffer: ArrayBuffer) {
   const surface = document.createElement("canvas");
   surface.width = 384;
   surface.height = 512;
   const ctx = surface.getContext("2d")!;
   const views = images.map(image => {
      ctx.clearRect(0, 0, 384, 512);
      ctx.drawImage(image, 0, 0, 384, 512);
      return ctx.getImageData(0, 0, 384, 512).data;
   });
   const { mesh, samples } = portraitSurface(buffer);
   const data = new THREE.InterleavedBuffer(samples, 6);
   const colors = new Uint8Array(data.count * 3);
   const ranks = new Uint8Array(data.count);
   for (let i = 0; i < data.count; i++) {
      ranks[i] = sampleRank(samples, i * 6);
      const x = samples[i*6];
      const y = Math.round(256 - samples[i*6+1]);
      const z = samples[i*6+2];
      const side = Math.abs(x) > Math.abs(z) && Math.abs(samples[i*6+3]) > .65;
      const pixels = views[side ? (x < 0 ? 1 : 3) : (z < 0 ? 2 : 0)];
      const horizontal = side ? (x < 0 ? z : -z) : (z < 0 ? -x : x);
      const pixel = y * 384 + Math.round(horizontal + 192);
      const source = pixels[pixel*4+3] >= 128 ? pixel : (y < 180 ? 43 * 384 + 192 : 270 * 384 + 105);
      colors.set(pixels.subarray(source*4, source*4+3), i*3);
   }
   const geometry = new THREE.BufferGeometry();
   const order = Array.from(ranks.keys());
   order.sort((a, b) => ranks[a] - ranks[b] || (a * .61803398875 % 1) - (b * .61803398875 % 1));
   geometry.setIndex(order);
   geometry.setAttribute("position", new THREE.InterleavedBufferAttribute(data, 3, 0));
   geometry.setAttribute("normal", new THREE.InterleavedBufferAttribute(data, 3, 3));
   geometry.setAttribute("pigment", new THREE.BufferAttribute(colors, 3, true));
   return { geometry, mesh };
}
export async function createPortrait(canvas: HTMLCanvasElement, images: HTMLImageElement[], signal: AbortSignal, solid: boolean, onFrame?: () => void) {
   const response = await fetch(depthUrl, { signal });
   const buffer = await response.arrayBuffer();
   if (!response.ok) throw new Error("Unable to load portrait surface");
   signal.throwIfAborted();
   const { geometry, mesh } = createGeometry(images, buffer);
   const albedo = solid ? await loadSolid(mesh, signal) : null;
   const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: solid });
   const camera = new THREE.OrthographicCamera(-192, 192, 256, -256, 1, 1000);
   camera.position.z = 500;
   // Apply the same neck rotation to the visible points and their depth mask.
   const poseShader = `
      uniform float pitch;
      mat2 neckRotation(vec3 p) {
         // Follow the underside of the jaw in front and stop above the collar at the nape.
         float jaw = clamp((p.z + 6.) / 48., 0., 1.);
         float nape = smoothstep(18., 70., -p.z);
         float boundary = 96. - 38. * jaw - 8. * nape;
         float weight = smoothstep(boundary - 27., boundary, p.y);
         // Keep the low tips rigid with the head without rotating the upper back.
         float tail = smoothstep(32., 50., p.y) * smoothstep(93., 101., -p.z);
         float angle = pitch * mix(weight, 1., tail);
         return mat2(cos(angle), sin(angle), -sin(angle), cos(angle));
      }
      vec4 projectPose(vec3 p) {
         p.yz = neckRotation(p) * (p.yz - vec2(105., -12.)) + vec2(105., -12.);
         return projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }
   `;
   const uniforms = {
      albedo: { value: albedo },
      pitch: { value: 0 }, blink: { value: 0 },
      tint: { value: new THREE.Color() }, original: { value: false },
      binary: { value: true }, bitStep: { value: 0 }, scale: { value: 1 },
   };
   const material = new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false,
      vertexShader: `
         ${poseShader}
         uniform float blink;
         attribute vec3 pigment;

         uniform float scale;
         uniform float bitStep;
         uniform bool original;
         uniform vec3 tint;
         varying vec3 ink;
         varying float bitValue;
         void main() {
            bitValue = step(.5, fract(sin(dot(position.xy, vec2(12.9898,78.233))) * 43758.5453));
            // Stagger flips across twelve groups anchored to the original samples.
            float group = mod(float(gl_VertexID), 12.);
            bitValue = mod(bitValue + floor((bitStep + group) / 12.), 2.);
            float luminance = dot(pigment, vec3(.299, .587, .114));
            vec3 n = normal;
            n.yz = neckRotation(position) * n.yz;
            n = normalMatrix * n;
            float shade = clamp(dot(n, vec3(-.28, .4, .84)), .18, 1.);
            ink = (original ? pigment * .95 + .12 : tint * (.58 + .78 * luminance)) * shade;
            // Lift deep shadows toward neutral gray without washing out highlights.
            float darkness = 1. - smoothstep(.06, .58, dot(ink, vec3(.299, .587, .114)));
            ink = mix(ink, vec3(.48), .32 * darkness);
            // Sweep a shade across fixed eye samples, keeping every glyph in place.
            vec2 center = position.x < -9. ? vec2(-30., 146.5) : vec2(13., 149.);
            vec2 eye = (position.xy - center) / vec2(14., 8.);
            if (position.z > 25. && dot(eye, eye) < 1.) {
               float curve = eye.x * eye.x;
               float lid = mix(1.25 - .5 * curve, -.5 + .5 * curve, blink);
               float covered = smoothstep(lid - .18, lid + .18, eye.y);
               float lash = 1. - smoothstep(.08, .36, abs(eye.y - lid));
               // Use the portfolio greens for both binary and dot eyes.
               vec3 mint = vec3(23., 232., 152.) / 255.;
               vec3 accent = vec3(128., 247., 200.) / 255.;
               float irisRadius = length(eye * vec2(1.5, 1.));
               vec3 iris = mix(accent, mint, smoothstep(0., .55, irisRadius));
               vec3 openEye = mix(ink, iris, 1. - smoothstep(.66, .86, irisRadius));
               vec3 lidColor = ink;
               ink = mix(openEye, lidColor * .14, covered);
               ink = mix(ink, lidColor, lash * blink);
            }
            gl_Position = projectPose(position);
            // Give each sprite enough depth tolerance to cover sloped surfaces.
            gl_Position.z -= .006;
            gl_PointSize = scale;
         }`,
      fragmentShader: `
         uniform bool binary;
         varying vec3 ink;
         varying float bitValue;
         void main() {
            vec2 p = gl_PointCoord - .5;
            float d = length(p) - .22;
            if (binary) {
               float zero = abs(length(p * vec2(1.55, 1.)) - .31) - .064;
               float one = max(abs(p.x) - .058, abs(p.y) - .36);
               float flag = max(abs(p.x + .08) - .11, abs(p.y + .29 + .68 * p.x) - .052);
               d = mix(zero, min(one, flag), bitValue);
            }
            float aa = max(.02, fwidth(d) * .55);
            gl_FragColor = vec4(ink, 1. - smoothstep(-aa, aa, d));
         }`,
   });
   const points = new THREE.Points(geometry, material);
   const mask = new THREE.ShaderMaterial({
      uniforms, colorWrite: solid, side: THREE.DoubleSide,
      vertexShader: solid ? poseShader + solidVertex : `${poseShader} void main() { gl_Position = projectPose(position); }`,
      fragmentShader: solid ? solidFragment : `void main() { gl_FragColor = vec4(0.); }`,
   });
   const occluder = new THREE.Mesh(mesh, mask);
   const scene = new THREE.Scene();
   scene.add(occluder);
   if (!solid) scene.add(points);
   const observer = new ResizeObserver(() => {
      renderer.setPixelRatio(Math.min(2, devicePixelRatio));
      renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
      draw();
   });
   if (canvas.isConnected) observer.observe(canvas);
   let size = 1;
   function draw() {
      uniforms.scale.value = size * canvas.height / 128;
      renderer.render(scene, camera);
      onFrame?.();
   }
   let bitTimer: number | undefined;
   function setBitAnimation(enabled: boolean) {
      if (enabled === (bitTimer !== undefined)) return;
      if (!enabled) {
         window.clearInterval(bitTimer);
         bitTimer = undefined;
         uniforms.bitStep.value = 0;
         return;
      }
      bitTimer = window.setInterval(() => {
         if (document.hidden || canvas.style.opacity === "0") return;
         uniforms.bitStep.value = (uniforms.bitStep.value + 1) % 24;
         draw();
      }, 120);
   }

   let frame = 0;
   let timer = 0;
   // Start the first blink during the binary fade-in.
   let firstPeak = 0;
   let cycle = 1;
   function scheduleBlink() {
      timer = window.setTimeout(blink, firstPeak + (cycle - 1) * 4000 - (cycle % 2 ? 160 : 220) - performance.now());
   }
   function blink() {
      const elapsed = performance.now() - (firstPeak + (cycle - 1) * 4000) + (cycle % 2 ? 160 : 220);
      const hold = cycle % 2 ? 65 : 125;
      const duration = hold + 150;
      const closure = Math.min(elapsed / 60, (duration - elapsed) / 90);
      uniforms.blink.value = THREE.MathUtils.smoothstep(closure, 0, 1);
      if (canvas.style.opacity !== "0") draw();
      if (elapsed < duration) {
         frame = requestAnimationFrame(blink);
      } else {
         cycle += 1 + Math.floor(elapsed / 4000);
         scheduleBlink();
      }
   }
   signal.addEventListener("abort", () => {
      window.clearInterval(bitTimer);
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      observer.disconnect();
      mesh.dispose();
      mask.dispose();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
   }, { once: true });
   return (settings: Settings) => {
      uniforms.pitch.value = settings.pitch;
      size = settings.size;
      geometry.setDrawRange(0, Math.round(geometry.getAttribute("position").count * settings.density / 100));
      uniforms.binary.value = settings.binary;
      setBitAnimation(!solid && settings.binary && settings.animateBits);
      uniforms.original.value = settings.original;
      uniforms.tint.value.set(settings.tint).convertLinearToSRGB();
      scene.rotation.y = settings.yaw;
      draw();
      if (!firstPeak) {
         firstPeak = performance.now() + (onFrame ? 190 : 4000);
         scheduleBlink();
      }
   };
}
