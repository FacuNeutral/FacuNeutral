import { Suspense, useEffect, useMemo } from "react";
import { useLoader } from "@react-three/fiber";
import { SRGBColorSpace, TextureLoader } from "three";
import textureUrl from "../../../models/tree/tree-model.jpg?url";
import VegetationInstances from "../../../shared/VegetationInstances";
import type { VegetationMotionProps } from "../../../shared/vegetationMotion";
import type { EnvironmentModelProps, EnvironmentPlacement } from "../../../shared/environmentModel";
import { peachMaterial, treeLightingMaterial, TREE_MODELS, type TreeVariant } from "./treeModel";

type TreePlacement = EnvironmentPlacement & VegetationMotionProps;

const TREE_WIND_STRENGTH_SCALE = 0.4;

function TexturedTrees({ placements, variant }: { placements: TreePlacement[]; variant: TreeVariant }) {
   const texture = useLoader(TextureLoader, textureUrl);
   const model = TREE_MODELS[variant];
   const material = useMemo(() => {
      const map = texture.clone();
      map.colorSpace = SRGBColorSpace;
      map.needsUpdate = true;
      const surface = model.material.clone();
      surface.vertexColors = false;
      surface.map = map;
      return variant === "peach" ? peachMaterial(surface) : treeLightingMaterial(surface);
   }, [texture, model, variant]);
   useEffect(() => () => { material.map?.dispose(); material.dispose(); }, [material]);
   return <VegetationInstances geometry={model.geometry} material={material} placements={placements} name={`${model.name}-instances`} heightFalloff={false} strengthScale={TREE_WIND_STRENGTH_SCALE} />;
}

export function TreeInstances({ placements, variant = "apple" }: { placements: TreePlacement[]; variant?: TreeVariant }) {
   if (!placements.length) return null;
   return <Suspense fallback={<VegetationInstances geometry={TREE_MODELS[variant].geometry} material={TREE_MODELS[variant].material} placements={placements} name={`tree-${variant}-loading`} heightFalloff={false} strengthScale={TREE_WIND_STRENGTH_SCALE} />}>
      <TexturedTrees placements={placements} variant={variant} />
   </Suspense>;
}

export default function Tree({ id = "tree", variant = "apple", ...props }: EnvironmentModelProps & VegetationMotionProps & { variant?: TreeVariant }) {
   return <TreeInstances variant={variant} placements={[{ id, ...props }]} />;
}
