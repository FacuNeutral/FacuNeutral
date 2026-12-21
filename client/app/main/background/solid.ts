import * as THREE from "three";
import attributesUrl from "../assets/bg/solid.bin?url";
import colorUrl from "../assets/bg/solid.jpg";

export async function loadSolid(mesh: THREE.BufferGeometry, signal: AbortSignal) {
   const [response, image] = await Promise.all([
      fetch(attributesUrl, { signal }),
      fetch(colorUrl, { signal }).then(result => result.blob()),
   ]);
   if (!response.ok) throw new Error("Unable to load portrait attributes");
   const data = new THREE.InterleavedBuffer(new Float32Array(await response.arrayBuffer()), 5);
   mesh.setAttribute("uv", new THREE.InterleavedBufferAttribute(data, 2, 0));
   mesh.setAttribute("normal", new THREE.InterleavedBufferAttribute(data, 3, 2));
   const bitmap = await createImageBitmap(image);
   if (signal.aborted) bitmap.close();
   signal.throwIfAborted();
   const texture = new THREE.Texture(bitmap);
   texture.flipY = false;
   texture.needsUpdate = true;
   signal.addEventListener("abort", () => {
      texture.dispose();
      bitmap.close();
   }, { once: true });
   return texture;
}

export const solidVertex = `
   varying vec2 texCoord;
   varying vec3 facing;
   varying vec3 localPosition;
   void main() {
      localPosition = position;
      texCoord = uv;
      vec3 n = normal;
      n.yz = neckRotation(position) * n.yz;
      facing = normalMatrix * n;
      gl_Position = projectPose(position);
   }
`;

export const solidFragment = `
   uniform sampler2D albedo;
   uniform float blink;
   varying vec2 texCoord;
   varying vec3 facing;
   varying vec3 localPosition;
   void main() {
      vec3 n = normalize(facing);
      float key = max(0., dot(n, normalize(vec3(-.45, .55, .8))));
      float rim = pow(1. - abs(n.z), 3.);
      vec3 color = texture2D(albedo, texCoord).rgb;
      if (texCoord.x < 0.) {
         float sheen = pow(max(0., dot(n, normalize(vec3(-.35, .7, .62)))), 8.);
         color = texCoord.y < 0. ? vec3(.025, .34, .23) :
            mix(vec3(.065, .04, .036), vec3(.24, .16, .13), texCoord.y) + vec3(.12, .09, .075) * sheen;
      }
      // Mask the painted iris in model space so the lid follows the head.
      if (blink > 0. && localPosition.z > 26.) {
         vec2 center = localPosition.x < -9. ? vec2(-30., 146.5) : vec2(13., 149.);
         vec2 eye = (localPosition.xy - center) / vec2(10., 4.5);
         float radius = dot(eye, eye);
         float edge = mix(1.1, -.82, blink) * (1. - eye.x * eye.x);
         float lid = (1. - smoothstep(.85, 1.5, radius)) * smoothstep(edge - .38, edge - .12, eye.y) * smoothstep(0., .3, blink);
         float lash = (1. - smoothstep(.06, .32, abs(eye.y - edge))) * blink;
         vec3 skin = mix(vec3(.81, .49, .36), vec3(1., .74, .58), smoothstep(-1., 1., eye.y));
         color = mix(color, mix(skin, vec3(.14, .07, .06), lash), lid);
      }
      gl_FragColor = vec4(color * (.78 + .34 * key) + vec3(.05, .09, .08) * rim, 1.);
   }
`;
