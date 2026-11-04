import { Bone, Box3, Float32BufferAttribute, Group, Mesh, Material, Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3, MathUtils } from "three";
import type { ChickenVariant } from "./Chicken.types";

/** Recolor only pale feathers, preserving the painted detail, eyes, comb, beak and feet. */
function decoratePlumage(material: Material, variant: ChickenVariant) {
   if (variant === "white") return;
   material.onBeforeCompile = (shader) => {
      shader.vertexShader = `varying vec3 henRestPosition;\n${shader.vertexShader}`.replace(
         "#include <begin_vertex>", "#include <begin_vertex>\nhenRestPosition = position;");
      shader.fragmentShader = `varying vec3 henRestPosition;\n${shader.fragmentShader}`.replace(
         "#include <color_fragment>", `#include <color_fragment>
         vec3 featherSource = diffuseColor.rgb;
         float featherMask = smoothstep(0.22, 0.36, featherSource.b / max(featherSource.r, 0.001))
            * smoothstep(0.055, 0.12, featherSource.r);
         float featherLight = dot(featherSource, vec3(0.2126, 0.7152, 0.0722));
         // Preserve the atlas's shadow-to-tip contrast in linear space, even on dark feathers.
         float featherRelief = pow(clamp(featherLight / 0.72, 0.0, 1.4), 1.55);
         vec3 p = henRestPosition;
         ${variant === "brown" ? `
         float neck = smoothstep(0.58, 0.82, p.y);
         vec3 pigment = mix(vec3(0.27, 0.095, 0.027), vec3(0.73, 0.42, 0.13), neck);
         // Follow the atlas's painted feather tips rather than adding geometric spots.
         float paleTips = smoothstep(0.66, 0.86, featherLight) * smoothstep(0.1, 0.25, abs(p.x));
         pigment = mix(pigment, vec3(0.92, 0.84, 0.67), paleTips * (1.0 - neck));
         vec3 plumage = pigment * (0.16 + featherRelief * 0.94);
         ` : `
         float sheen = smoothstep(-0.2, 0.25, p.z) * smoothstep(0.3, 0.75, p.y);
         vec3 pigment = mix(vec3(0.062, 0.070, 0.087), vec3(0.064, 0.098, 0.089), sheen);
         vec3 plumage = pigment * (0.1 + featherRelief * 1.15);
         `}
         diffuseColor.rgb = mix(featherSource, plumage, featherMask);
      `);
   };
   material.customProgramCacheKey = () => `hen-plumage-${variant}-v4`;
}

export type BirdRigSpec = {
   rest: { body: readonly [number, number, number]; head: readonly [number, number, number]; wing: readonly [number, number, number]; foot: readonly [number, number, number] };
   /** Smoothstep ranges [from, to] used to paint skin weights on the normalized model. */
   weights: { foot: readonly [number, number]; headY: readonly [number, number]; headZ: readonly [number, number]; wingX: readonly [number, number]; wingYLow: readonly [number, number]; wingYHigh: readonly [number, number]; wingZ: readonly [number, number]; wingBack: readonly [number, number]; footZ: readonly [number, number] };
   /** Multipliers over the shared motion cycles for birds with different neck length. */
   motion?: { peckBody?: number; peckHead?: number; peckDrop?: number; sleepHead?: number };
};

/** Rest-pose joint positions of the normalized (one-meter, +Z-facing) hen. */
export const HEN_SPEC: BirdRigSpec = {
   rest: { body: [0, 0.42, 0], head: [0, 0.3, 0.2], wing: [0.3, 0.13, 0], foot: [0.2, 0.18, 0.15] },
   weights: { foot: [0.14, 0.22], headY: [0.66, 0.84], headZ: [0.08, 0.2], wingX: [0.2, 0.29], wingYLow: [0.3, 0.4], wingYHigh: [0.62, 0.7], wingZ: [0.2, 0.32], wingBack: [-10, -9], footZ: [-10, -9] },
};
export const HEN_REST = HEN_SPEC.rest;

/** Rest-pose joints of the normalized rooster; its tail rises behind the body and the head sits high at the front. */
export const ROOSTER_SPEC: BirdRigSpec = {
   // Joints are relative to their parent: head and wings to the body (y 0.45), feet to the root.
   rest: { body: [0, 0.45, 0.15], head: [0, 0.23, 0.15], wing: [0.2, 0.15, 0.1], foot: [0.14, 0.12, 0.26] },
   weights: { foot: [0.1, 0.2], headY: [0.68, 0.76], headZ: [0.0, 0.14], wingX: [0.1, 0.24], wingYLow: [0.25, 0.45], wingYHigh: [0.62, 0.74], wingZ: [0.3, 0.5], wingBack: [-0.5, -0.3], footZ: [0.05, 0.15] },
   // Long neck: peck needs a deeper dive to reach the ground, sleep a shallower head tuck.
   motion: { peckBody: 1.05, peckHead: 1.2, peckDrop: 1.3, sleepHead: 0.4 },
};

/** Add an instance-owned skin to the original hen mesh without changing its UVs or materials. */
export function createHenRig(source: Group, spec: BirdRigSpec = HEN_SPEC, variant: ChickenVariant = "white") {
   source.updateMatrixWorld(true);
   const bounds = new Box3().setFromObject(source);
   const center = bounds.getCenter(new Vector3());
   const height = bounds.max.y - bounds.min.y;
   const model = new Group();
   model.name = "hen-rig";
   const joint = (name: string, position: readonly [number, number, number], parent: Bone | Group) => {
      const bone = new Bone();
      bone.name = name;
      bone.position.set(...position);
      parent.add(bone);
      return bone;
   };
   const { body: b, head: h, wing: w, foot: f } = spec.rest;
   const wt = spec.weights;
   const root = joint("root", [0, 0, 0], model);
   const body = joint("body", b, root);
   const head = joint("head", h, body);
   const wingLeft = joint("wing-left", w, body);
   const wingRight = joint("wing-right", [-w[0], w[1], w[2]], body);
   // Feet stay on the ground while the torso pitches; they follow the root during jumps.
   const footLeft = joint("foot-left", f, root);
   const footRight = joint("foot-right", [-f[0], f[1], f[2]], root);
   const skeleton = new Skeleton([root, body, head, wingLeft, wingRight, footLeft, footRight]);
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
         const foot = (1 - MathUtils.smoothstep(y, ...wt.foot)) * MathUtils.smoothstep(z, ...wt.footZ);
         const headWeight = MathUtils.smoothstep(y, ...wt.headY) * MathUtils.smoothstep(z, ...wt.headZ);
         const wing = MathUtils.smoothstep(Math.abs(x), ...wt.wingX)
            * MathUtils.smoothstep(y, ...wt.wingYLow) * (1 - MathUtils.smoothstep(y, ...wt.wingYHigh))
            * (1 - MathUtils.smoothstep(z, ...wt.wingZ)) * MathUtils.smoothstep(z, ...wt.wingBack) * (1 - headWeight) * (1 - foot);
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
      for (const entry of Array.isArray(material) ? material : [material]) decoratePlumage(entry, variant);
      const mesh = new SkinnedMesh(geometry, material);
      mesh.name = node.name || "bird-plumage";
      mesh.boundingBox = geometry.boundingBox!.clone();
      mesh.boundingSphere = geometry.boundingSphere!.clone();
      mesh.castShadow = mesh.receiveShadow = true;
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

export type HenRig = ReturnType<typeof createHenRig>;
