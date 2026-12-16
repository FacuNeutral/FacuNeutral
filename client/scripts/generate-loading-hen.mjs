// Derive the loading illustration from the user's GLB without loading its textures at startup.
// Run from portfolio/: node scripts/generate-loading-hen.mjs
import { readFile, writeFile } from "node:fs/promises";
import { Matrix4, Quaternion, Vector3 } from "three";

const source = new URL("../app/iagro/use-cases/canvas/assets/models/entities/hen.glb", import.meta.url);
const destination = new URL("../app/iagro/use-cases/canvas/assets/models/entities/hen-loading", import.meta.url);
const file = await readFile(source);
const jsonSize = file.readUInt32LE(12);
const gltf = JSON.parse(file.subarray(20, 20 + jsonSize).toString());
const binary = file.subarray(28 + jsonSize);
function accessor(index) {
   const spec = gltf.accessors[index], view = gltf.bufferViews[spec.bufferView];
   const components = spec.type === "VEC3" ? 3 : 1;
   const bytes = spec.componentType === 5126 ? 4 : spec.componentType === 5125 ? 4 : 2;
   const read = spec.componentType === 5126 ? "readFloatLE" : spec.componentType === 5125 ? "readUInt32LE" : "readUInt16LE";
   return Array.from({ length: spec.count }, (_, i) => Array.from({ length: components }, (_, c) =>
      binary[read]((view.byteOffset ?? 0) + (spec.byteOffset ?? 0) + i * (view.byteStride ?? components * bytes) + c * bytes)));
}

const triangles = [];
function visit(index, parent = new Matrix4()) {
   const node = gltf.nodes[index];
   const local = node.matrix ? new Matrix4().fromArray(node.matrix) : new Matrix4().compose(
      new Vector3().fromArray(node.translation ?? [0, 0, 0]), new Quaternion().fromArray(node.rotation ?? [0, 0, 0, 1]),
      new Vector3().fromArray(node.scale ?? [1, 1, 1]));
   const world = parent.clone().multiply(local);
   for (const primitive of node.mesh === undefined ? [] : gltf.meshes[node.mesh].primitives) {
      if (primitive.mode !== undefined && primitive.mode !== 4) throw new Error("Only triangle GLB primitives are supported.");
      const vertices = accessor(primitive.attributes.POSITION).map(p => new Vector3().fromArray(p).applyMatrix4(world));
      const indices = primitive.indices === undefined ? vertices.map((_, i) => i) : accessor(primitive.indices).flat();
      for (let i = 0; i < indices.length; i += 3) triangles.push(indices.slice(i, i + 3).map(index => vertices[index]));
   }
   for (const child of node.children ?? []) visit(child, world);
}
for (const node of gltf.scenes[gltf.scene ?? 0].nodes) visit(node);

// Four orthographic views form a lightweight 3D turntable for the loading overlay.
const up = new Vector3(0, 1, 0), light = new Vector3(-.3, .8, .7).normalize();
for (const [index, angle] of [0, 90, 180, 270].entries()) {
   const yaw = angle * Math.PI / 180;
   const rotate = point => point.clone().applyAxisAngle(up, yaw);
   const right = new Vector3(1, 0, 0), eye = new Vector3(0, 0, 1);
   const viewTriangles = triangles.map(triangle => triangle.map(rotate));
   const projected = viewTriangles.flat().map(p => [p.dot(right), p.dot(up)]);
   const minX = Math.min(...projected.map(p => p[0])), maxX = Math.max(...projected.map(p => p[0]));
   const minY = Math.min(...projected.map(p => p[1])), maxY = Math.max(...projected.map(p => p[1]));
   const scale = Math.min(170 / (maxX - minX), 145 / (maxY - minY));
   const project = p => [110 + (p.dot(right) - (minX + maxX) / 2) * scale, 171 - (p.dot(up) - minY) * scale];
   viewTriangles.sort((a, b) => a.reduce((n, p) => n + p.dot(eye), 0) - b.reduce((n, p) => n + p.dot(eye), 0));
   const paths = viewTriangles.map(([a, b, c]) => {
      const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      const shade = Math.round(95 + 160 * Math.max(0, normal.dot(light)));
      const coordinates = [a, b, c].map(p => project(p).map(v => v.toFixed(2)).join(" "));
      return `<path d="M${coordinates.join("L")}Z" fill="rgb(${shade},${shade},${shade})" stroke="white" stroke-opacity=".13" stroke-width=".28"/>`;
   });
   await writeFile(new URL(`hen-loading-${index}.svg`, destination), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 195"><!-- ${angle} degree view of user-provided hen.glb. -->${paths.join("")}</svg>\n`);
}
console.log(`Generated ${triangles.length} triangles in four views from hen.glb.`);
