import { Bone, Box3, Float32BufferAttribute, Group, Mesh, Material, Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3, MathUtils } from "three";

/** Add an instance-owned skin to the original mesh without changing its UVs or materials. */
export function createDuckRig(source: Group) {
   source.updateMatrixWorld(true);
   const bounds = new Box3().setFromObject(source);
   const center = bounds.getCenter(new Vector3());
   const height = bounds.max.y - bounds.min.y;
   const model = new Group();
   model.name = "duck-rig";
   const joint = (name: string, position: [number, number, number], parent: Bone | Group) => {
      const bone = new Bone();
      bone.name = name;
      bone.position.set(...position);
      parent.add(bone);
      return bone;
   };
   const root = joint("root", [0, 0, 0], model);
   const body = joint("body", [0, 0.42, -0.07], root);
   const head = joint("head", [0, 0.23, 0.27], body);
   const wingLeft = joint("wing-left", [0.17, 0.12, 0.01], body);
   const wingRight = joint("wing-right", [-0.17, 0.12, 0.01], body);
   // Feet stay on the ground while the torso pitches; they follow the root during jumps.
   const footLeft = joint("foot-left", [0.10, 0.12, -0.13], root);
   const footRight = joint("foot-right", [-0.10, 0.12, -0.13], root);
   const bones = [root, body, head, wingLeft, wingRight, footLeft, footRight];
   const skeleton = new Skeleton(bones);
   model.updateMatrixWorld(true);
   skeleton.calculateInverses();
   const point = new Vector3();
   const meshes: SkinnedMesh[] = [];
   const materials: Material[] = [];
   source.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      const geometry = node.geometry.clone();
      geometry.applyMatrix4(node.matrixWorld);
      geometry.translate(-center.x, -bounds.min.y, -center.z);
      geometry.scale(1 / height, 1 / height, 1 / height);
      const positions = geometry.getAttribute("position");
      const indices = new Uint16Array(positions.count * 4);
      const weights = new Float32Array(positions.count * 4);
      for (let i = 0; i < positions.count; i++) {
         point.fromBufferAttribute(positions, i);
         const { x, y, z } = point;
         // Low tail feathers must remain attached to the torso, not the feet.
         const foot = (1 - MathUtils.smoothstep(y, 0.12, 0.23)) * MathUtils.smoothstep(z, -0.34, -0.25);
         const headWeight = MathUtils.smoothstep(y, 0.57, 0.76) * MathUtils.smoothstep(z, 0.02, 0.18);
         // Ramps start close to the shoulder so the whole wing, including its root, follows the flap.
         const wing = MathUtils.smoothstep(Math.abs(x), 0.06, 0.18)
            * MathUtils.smoothstep(y, 0.2, 0.28) * (1 - MathUtils.smoothstep(y, 0.62, 0.74))
            * (1 - MathUtils.smoothstep(z, 0.04, 0.22)) * (1 - headWeight) * (1 - foot);
         const headInfluence = headWeight * (1 - foot);
         indices.set([1, 2, x >= 0 ? 3 : 4, x >= 0 ? 5 : 6], i * 4);
         weights.set([1 - foot - headInfluence - wing, headInfluence, wing, foot], i * 4);
      }
      geometry.setAttribute("skinIndex", new Uint16BufferAttribute(indices, 4));
      geometry.setAttribute("skinWeight", new Float32BufferAttribute(weights, 4));
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
      const material = Array.isArray(node.material) ? node.material.map((m) => m.clone()) : node.material.clone();
      materials.push(...(Array.isArray(material) ? material : [material]));
      const mesh = new SkinnedMesh(geometry, material);
      mesh.name = node.name || "duck-plumage";
      // Box3 must see model-space bounds, even before the first skeleton update.
      mesh.boundingBox = geometry.boundingBox!.clone();
      mesh.boundingSphere = geometry.boundingSphere!.clone();
      mesh.castShadow = mesh.receiveShadow = true;
      // Rest-pose bounds do not cover jumping or extended wings.
      mesh.frustumCulled = false;
      model.add(mesh);
      mesh.bind(skeleton);
      meshes.push(mesh);
   });
   return { model, meshes, body, head, wingLeft, wingRight, footLeft, footRight, dispose: () => {
      meshes.forEach((mesh) => mesh.geometry.dispose());
      // Textures stay owned by the cached GLB.
      materials.forEach((material) => material.dispose());
      skeleton.dispose();
   } };
}

export type DuckRig = ReturnType<typeof createDuckRig>;
