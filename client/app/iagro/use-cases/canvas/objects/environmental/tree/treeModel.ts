import { Color, Float32BufferAttribute, Mesh, MeshStandardMaterial } from "three";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import obj from "../../../models/tree/tree-model.obj?raw";
import surfaceData from "../../../models/tree/tree-surfaces.json";
import { createEnvironmentModel } from "../../../shared/environmentModel";

export type TreeVariant = "apple" | "peach";

const source = new OBJLoader().parse(obj);
const parts = source.children.map((child) => (child as Mesh).geometry);
const geometry = mergeGeometries(parts)!;
parts.forEach((part) => part.dispose());
source.traverse((child) => {
   if (child instanceof Mesh) {
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      materials.forEach((material) => material.dispose());
   }
});
geometry.computeBoundingBox();
const bounds = geometry.boundingBox!;
const scale = 3.8 / (bounds.max.y - bounds.min.y);
geometry.translate(-(bounds.min.x + bounds.max.x) / 2, -bounds.min.y, -(bounds.min.z + bounds.max.z) / 2);
geometry.scale(scale, scale, scale);
geometry.computeBoundingBox();
geometry.computeBoundingSphere();

// A fused mesh must deform by position, never by texture color or face label:
// duplicated vertices on UV seams need exactly the same displacement.
// Anchor the roots and main trunk, then gently bend the connected crown.
const positions = geometry.getAttribute("position");
const weights = new Float32Array(positions.count);
export const TREE_TRUNK_HEIGHT = 3.8 * 0.46;
export const TREE_TRUNK_RADIUS = 3.8 * 0.13;
function smoothRange(value: number, start: number, end: number) {
   const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
   return t * t * (3 - 2 * t);
}
for (let i = 0; i < positions.count; i++) {
   const y = positions.getY(i);
   const radius = Math.hypot(positions.getX(i), positions.getZ(i));
   const lateral = smoothRange(radius, TREE_TRUNK_RADIUS, 3.8 * 0.25);
   const upper = smoothRange(y, TREE_TRUNK_HEIGHT, 3.8 * 0.72);
   const roots = smoothRange(y, 3.8 * 0.18, 3.8 * 0.28);
   weights[i] = 0.10 * roots * Math.max(lateral, upper);
}
geometry.setAttribute("vegetationWeight", new Float32BufferAttribute(weights, 1));
const fruitMask = new Float32Array(positions.count);
surfaceData.fruitFaces.forEach((fruit, face) => fruitMask.fill(fruit, face * 3, face * 3 + 3));
geometry.setAttribute("treeFruit", new Float32BufferAttribute(fruitMask, 1));
const leafMask = new Float32Array(positions.count);
const leafColors = new Float32Array(positions.count * 3);
surfaceData.kinds.forEach((kind, face) => {
   if (kind !== "leaf") return;
   leafMask.fill(1, face * 3, face * 3 + 3);
   const rgb = surfaceData.colors[face];
   const color = new Color().setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, "srgb");
   for (let corner = 0; corner < 3; corner++) color.toArray(leafColors, (face * 3 + corner) * 3);
});
geometry.setAttribute("treeLeaf", new Float32BufferAttribute(leafMask, 1));
geometry.setAttribute("treeLeafColor", new Float32BufferAttribute(leafColors, 3));

/** Faceted surfaces with matte foliage/wood and softer fruit highlights. */
export function treeLightingMaterial(material: MeshStandardMaterial, peach = false) {
   material.flatShading = true;
   material.roughness = 0.84;
   material.metalness = 0;
   material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
         .replace("#include <common>", "#include <common>\nattribute float treeFruit;\nattribute float treeLeaf;\nattribute vec3 treeLeafColor;\nvarying float treeFruitMask;\nvarying float treeLeafMask;\nvarying vec3 treeFoliageColor;")
         .replace("#include <begin_vertex>", "#include <begin_vertex>\ntreeFruitMask = treeFruit;\ntreeLeafMask = treeLeaf;\ntreeFoliageColor = treeLeafColor;");
      shader.fragmentShader = shader.fragmentShader
         .replace("#include <common>", "#include <common>\nvarying float treeFruitMask;\nvarying float treeLeafMask;\nvarying vec3 treeFoliageColor;")
         .replace("#include <map_fragment>", `
            #include <map_fragment>
            // Use the leaf facet's clean green sample instead of atlas spill
            // from adjacent wood/fruit regions. Keep their textures unchanged.
            if (treeLeafMask > 0.5) diffuseColor.rgb = treeFoliageColor;
         `)
         .replace("#include <roughnessmap_fragment>", `
            #include <roughnessmap_fragment>
            roughnessFactor = mix(0.84, 0.38, step(0.5, treeFruitMask));
         `)
         .replace("#include <aomap_fragment>", `
            #include <aomap_fragment>
            // Gentle sky bounce keeps thin leaves luminous in shadow, without
            // adding an emissive glow or replacing time-of-day illumination.
            bool treeFoliage = treeLeafMask > 0.5;
            reflectedLight.indirectDiffuse *= treeFoliage ? 1.65 : 1.12;
            reflectedLight.directDiffuse *= 1.06;
         `);
      if (peach) shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `
         #include <map_fragment>
         vec3 treeColor = diffuseColor.rgb;
         // Recolor the complete fruit shell, including its pale highlights.
         if (treeFruitMask > 0.5) diffuseColor.rgb = vec3(
            treeColor.r,
            clamp(treeColor.g * 0.65 + treeColor.r * 0.32, treeColor.r * 0.30, treeColor.r * 0.72),
            clamp(treeColor.b * 0.65 + treeColor.r * 0.025, treeColor.r * 0.025, treeColor.r * 0.26)
         );
      `);
   };
   material.customProgramCacheKey = () => `tree-${peach ? "peach" : "apple"}-lighting-v5`;
   return material;
}

/** Recolor in linear space, preserving the texture's painted facet shading. */
export const peachMaterial = (material: MeshStandardMaterial) => treeLightingMaterial(material, true);

function buildTree(variant: TreeVariant) {
   const result = geometry.clone();
   const colors: number[] = [];
   surfaceData.colors.forEach((rgb, face) => {
      const color = new Color().setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, "srgb");
      if (variant === "peach") {
         if (surfaceData.fruitFaces[face]) color.setRGB(color.r,
            Math.max(color.r * 0.30, Math.min(color.r * 0.72, color.g * 0.65 + color.r * 0.32)),
            Math.max(color.r * 0.025, Math.min(color.r * 0.26, color.b * 0.65 + color.r * 0.025)));
      }
      for (let corner = 0; corner < 3; corner++) colors.push(color.r, color.g, color.b);
   });
   result.setAttribute("color", new Float32BufferAttribute(colors, 3));
   const name = `tree-${variant}`;
   result.name = name;
   return { name, geometry: result,
      material: treeLightingMaterial(new MeshStandardMaterial({ vertexColors: true })),
      source: "app/iagro/use-cases/canvas/models/tree/tree-model.obj" };
}

export const TREE_MODELS = { apple: buildTree("apple"), peach: buildTree("peach") };
geometry.dispose();
export const TREE_MODEL = TREE_MODELS.apple;
export const createTreeModel = (variant: TreeVariant = "apple") => {
   const root = createEnvironmentModel(TREE_MODELS[variant]);
   root.userData.procedural = false;
   return root;
};
