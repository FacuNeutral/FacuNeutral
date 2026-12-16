import { Group, Mesh, InstancedMesh, Matrix4, Vector3 } from "three";

/** Sample actual surfaces after mounting, without cloning models, allocating filled proxies or changing their materials. */
export function surfacePoints(group: Group, limit: number) {
   group.updateWorldMatrix(true, true);
   const meshes: { mesh: Mesh; weight: number }[] = [];
   let total = 0;
   group.traverse(object => {
      if (!(object instanceof Mesh)) return;
      const vertices = object.geometry.getAttribute("position");
      if (!vertices?.count) return;
      const weight = vertices.count * (object instanceof InstancedMesh ? object.count : 1);
      total += weight; meshes.push({ mesh: object, weight });
   });
   if (!total || !limit) return new Float32Array();
   const points = new Float32Array(limit * 3), position = new Vector3(), second = new Vector3(), third = new Vector3(), instance = new Matrix4();
   let cursor = 0, threshold = meshes[0].weight;
   for (let i = 0; i < limit; i++) {
      const pick = (i + .5) / limit * total;
      while (pick > threshold && cursor < meshes.length - 1) threshold += meshes[++cursor].weight;
      const mesh = meshes[cursor].mesh, vertices = mesh.geometry.getAttribute("position");
      const index = mesh.geometry.index, triangles = Math.floor((index?.count ?? vertices.count) / 3);
      const triangle = Math.min(triangles - 1, Math.floor(((i * .61803398875) % 1) * triangles)) * 3;
      const vertex = (corner: number) => index ? index.getX(triangle + corner) : triangle + corner;
      const a = Math.sqrt((i * .41421356237) % 1), b = (i * .73205080757) % 1;
      position.fromBufferAttribute(vertices, vertex(0)).multiplyScalar(1 - a);
      second.fromBufferAttribute(vertices, vertex(1)).multiplyScalar(a * (1 - b));
      third.fromBufferAttribute(vertices, vertex(2)).multiplyScalar(a * b);
      position.add(second).add(third);
      if (mesh instanceof InstancedMesh && mesh.count) {
         mesh.getMatrixAt(Math.floor(((i * .754877666) % 1) * mesh.count), instance); position.applyMatrix4(instance);
      }
      position.applyMatrix4(mesh.matrixWorld); position.toArray(points, i * 3);
   }
   return points;
}

