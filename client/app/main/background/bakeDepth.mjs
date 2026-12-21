// Run with node app/main/background/bakeDepth.mjs after replacing pj.glb.
import { readFileSync, writeFileSync } from "node:fs";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { CatmullRomCurve3, Triangle, Vector3 } from "three";

const model = readFileSync(new URL("../assets/models/pj.glb", import.meta.url));
const end = 20 + model.readUInt32LE(12);
const gltf = JSON.parse(model.subarray(20, end));
const mesh = gltf.meshes[0].primitives[0];
await MeshoptDecoder.ready;

function decode(accessor, Type) {
   const view = gltf.bufferViews[gltf.accessors[accessor].bufferView];
   const { count, byteStride, byteOffset, byteLength, mode, filter } = view.extensions.EXT_meshopt_compression;
   const start = end + 8 + byteOffset;
   const data = new Uint8Array(count * byteStride);
   MeshoptDecoder.decodeGltfBuffer(data, count, byteStride, model.subarray(start, start + byteLength), mode, filter);
   return new Type(data.buffer);
}

const vertices = decode(mesh.attributes.POSITION, Float32Array);
const bodyIndices = decode(mesh.indices, Uint16Array);
// Keep the indexed surface for depth testing, without the model's textures.
const surface = [];
for (let i = 0; i < vertices.length; i += 3) {
   surface.push(new Vector3(-1 - vertices[i+2] * 512, vertices[i+1] * 505 - 17, vertices[i] * 512));
}

// Build overlapping, tapered locks along the nape. A negative U identifies
// untextured strands, with V carrying their individual highlight strength.
// Scale both strand widths and their spacing around the original centerline.
const thickness = .6;
const hair = [];
const triangles = [];
function lock(path, radii, tone) {
   const curve = new CatmullRomCurve3(path.map(p => new Vector3(...p)));
   const steps = (path.length - 1) * 4;
   const frames = curve.computeFrenetFrames(steps, false);
   const sides = 10;
   for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const center = curve.getPointAt(t);
      // Seat the tie slightly deeper and bring the hanging locks closer to the nape.
      const drop = Math.max(0, Math.min(1, (128 - center.y) / 20));
      center.z += 3 + 8 * drop * drop * (3 - 2 * drop);
      const u = curve.getUtoTmapping(t) * (radii.length - 1);
      const k = Math.min(Math.floor(u), radii.length - 2);
      const radius = radii[k] + (radii[k+1] - radii[k]) * (u - k);
      const first = surface.length;
      for (let j = 0; j < sides; j++) {
         const angle = j * 2 * Math.PI / sides;
         const radial = frames.normals[i].clone().multiplyScalar(Math.cos(angle))
            .addScaledVector(frames.binormals[i], Math.sin(angle));
         surface.push(center.clone().addScaledVector(radial, radius * thickness));
         hair.push(-1, tone, ...radial);
         if (!i) continue;
         const a = first + j, b = first + (j + 1) % sides;
         triangles.push(a - sides, b - sides, a, a, b - sides, b);
      }
   }
}

lock([[0,133,-73],[0,131,-88],[0,128,-98],[0,122,-106]], [21,16,12,10], .32);
lock([[0,130,-90],[0,129,-92],[0,127,-97],[0,126,-99]], [14,16,15,11], -1);
lock([[0,127,-96],[0,119,-111],[1,101,-117],[2,81,-113],[1,66,-120]], [10,17,18,11,0], .3);
for (let i = 0; i < 9; i++) {
   const a = i * 2 * Math.PI / 9;
   const x = thickness * Math.cos(a), z = thickness * Math.sin(a);
   const tip = 63 + 8 * Math.cos(3*a) + 5 * Math.sin(a);
   lock([[6*x,127,-97],[12*x,122+4*Math.sin(a),-111+6*z],[16*x+2,106,-118+13*z],
      [13*x+5,87+5*Math.sin(a),-114+12*z],[15*x,tip+4,-117+14*z],[20*x-3,tip,-128+12*z]],
      [4,7,8,6,3,0], .38 + .26 * Math.sin(5*a));
}
for (const sign of [-thickness, thickness]) {
   lock([[sign*7,126,-102],[sign*18,122,-114],[sign*24,107,-118-5*thickness],
      [sign*23,94,-116-17*thickness],[sign*27,99,-117-24*thickness]], [2,4,3,2,0], .65);
}
if (surface.length > 65535) throw new Error("Portrait exceeds 16-bit index capacity");
const indices = new Uint16Array([...bodyIndices, ...triangles]);

// Sample each triangle on the grid facing its dominant axis, including the sides and back.
const samples = [];
const normal = new Vector3();
const weights = new Vector3();
const point = new Vector3();
const grid = new Vector3();
const step = 4;

for (let i = 0; i < indices.length; i += 3) {
   const triangle = new Triangle(...Array.from(indices.subarray(i, i + 3), index => surface[index]));
   triangle.getNormal(normal);
   const axis = normal.toArray().map(Math.abs);
   const depth = axis.indexOf(Math.max(...axis));
   const u = (depth + 1) % 3;
   const v = (depth + 2) % 3;
   const projected = triangle.clone();
   for (const vertex of [projected.a, projected.b, projected.c]) vertex.setComponent(depth, 0);
   const min = projected.a.clone().min(projected.b).min(projected.c);
   const max = projected.a.clone().max(projected.b).max(projected.c);
   const first = axis => Math.ceil((min.getComponent(axis) - 2) / step) * step + 2;
   for (let x = first(u); x <= max.getComponent(u); x += step) {
      for (let y = first(v); y <= max.getComponent(v); y += step) {
         grid.set(0, 0, 0).setComponent(u, x).setComponent(v, y);
         if (!projected.getBarycoord(grid, weights) || Math.min(...weights) < 0) continue;
         point.copy(triangle.a).multiplyScalar(weights.x)
            .addScaledVector(triangle.b, weights.y).addScaledVector(triangle.c, weights.z);
         samples.push(...point, ...normal);
      }
   }
}

const blocks = [
   new Uint32Array([surface.length * 3, indices.length]),
   new Float32Array(surface.flatMap(vertex => vertex.toArray())),
   indices,
   new Float32Array(samples),
];
writeFileSync(new URL("../assets/bg/depth.bin", import.meta.url), Buffer.concat(blocks.map(block => Buffer.from(block.buffer))));

// Only the solid viewer needs the GLB's original color map and vertex attributes.
const uv = decode(mesh.attributes.TEXCOORD_0, Float32Array);
const normals = decode(mesh.attributes.NORMAL, Int8Array);
const attributes = new Float32Array(surface.length * 5);
for (let i = 0; i < vertices.length / 3; i++) {
   attributes.set([uv[2*i], uv[2*i+1], -normals[4*i+2]/127, normals[4*i+1]/127, normals[4*i]/127], 5*i);
}
attributes.set(hair, vertices.length / 3 * 5);
const textureIndex = gltf.materials[mesh.material].pbrMetallicRoughness.baseColorTexture.index;
const image = gltf.images[gltf.textures[textureIndex].source];
const view = gltf.bufferViews[image.bufferView];
const start = end + 8 + view.byteOffset;
writeFileSync(new URL("../assets/bg/solid.bin", import.meta.url), Buffer.from(attributes.buffer));
writeFileSync(new URL("../assets/bg/solid.jpg", import.meta.url), model.subarray(start, start + view.byteLength));
