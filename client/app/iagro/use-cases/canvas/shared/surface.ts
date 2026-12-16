import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import type { Material, Object3D, Texture } from "three";
import { Mesh, MeshStandardMaterial } from "three";

/** Per-object finish overrides; an absent value keeps the model's original material. */
export type Surface = { roughness?: number; reflection?: number };

type Base = { roughness: number; metalness: number; envMapIntensity: number; roughnessMap: Texture | null; metalnessMap: Texture | null };
const bases = new WeakMap<Material, Base>();

const standardMaterials = (root: Object3D) => {
   const found: MeshStandardMaterial[] = [];
   root.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
         if (material instanceof MeshStandardMaterial) found.push(material);
      }
   });
   return found;
};

/**
 * Applies finish overrides to every standard material under `root` (materials must be instance-owned).
 * `roughness` goes from 0 (glossy) to 5: 1 is fully rough, and 1–5 progressively fades metalness and
 * environment reflections until the look is fully matte. `reflection` scales environment reflections.
 */
export function useSurface(root: Object3D, surface?: Surface) {
   const environment = useThree((state) => state.scene.environment);
   useEffect(() => {
      for (const material of standardMaterials(root)) {
         const base = bases.get(material) ?? {
            roughness: material.roughness, metalness: material.metalness, envMapIntensity: material.envMapIntensity,
            roughnessMap: material.roughnessMap, metalnessMap: material.metalnessMap,
         };
         bases.set(material, base);
         const roughness = surface?.roughness;
         // The baked roughness/metalness maps multiply the factors, so they must go for the slider to reach full matte.
         material.roughnessMap = roughness === undefined ? base.roughnessMap : null;
         material.roughness = roughness === undefined ? base.roughness : Math.min(roughness, 1);
         const matte = roughness === undefined ? 0 : Math.min(Math.max((roughness - 1) / 4, 0), 1);
         material.metalnessMap = matte > 0 ? null : base.metalnessMap;
         material.metalness = base.metalness * (1 - matte);
         material.envMapIntensity = (surface?.reflection ?? base.envMapIntensity) * (1 - matte);
         // Material-level intensity only affects an explicitly assigned environment map.
         if (surface?.reflection !== undefined && !material.envMap && environment) material.envMap = environment;
         material.needsUpdate = true;
      }
   }, [root, surface?.roughness, surface?.reflection, environment]);
}
