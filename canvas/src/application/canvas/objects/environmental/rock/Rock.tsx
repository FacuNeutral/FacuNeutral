import { useMemo } from "react";
import { SceneAssetBoundary } from "../../../core/loadingContext";
import { useGLTF } from "@react-three/drei";
import { Box3, Mesh, MeshStandardMaterial, Vector3, type Object3D } from "three";
import { rockModelUrls } from "../../../assets/manifest";
import EnvironmentInstances from "../../../shared/EnvironmentInstances";
import type { EnvironmentModel, EnvironmentModelProps, EnvironmentPlacement } from "../../../shared/environmentModel";
import type { RockVariant } from "./rockModel";

const preparedModels = new WeakMap<Object3D, EnvironmentModel[]>();

function LoadedRocks({ placements, variant }: { placements: EnvironmentPlacement[]; variant: RockVariant }) {
   const { scene } = useGLTF(rockModelUrls[variant]);
   const parts = useMemo(() => {
      const cached = preparedModels.get(scene);
      if (cached) return cached;
      scene.updateMatrixWorld(true);
      const bounds = new Box3().setFromObject(scene);
      const center = bounds.getCenter(new Vector3());
      const scale = 1 / (bounds.max.y - bounds.min.y);
      const models: EnvironmentModel[] = [];
      scene.traverse((node) => {
         if (!(node instanceof Mesh)) return;
         // Bake the node transform into a private geometry; cached GLB resources stay shared.
         const geometry = node.geometry.clone();
         geometry.applyMatrix4(node.matrixWorld);
         geometry.translate(-center.x, -bounds.min.y, -center.z);
         geometry.scale(scale, scale, scale);
         geometry.computeBoundingBox();
         geometry.computeBoundingSphere();
         models.push({ name: `rock-${variant}-${models.length}`, geometry,
            material: node.material as MeshStandardMaterial, source: rockModelUrls[variant] });
      });
      preparedModels.set(scene, models);
      return models;
   }, [scene, variant]);
   return <group dispose={null}>{parts.map((model) => (
      <EnvironmentInstances key={model.name} model={model} placements={placements} castShadow={false} receiveShadow={false} />
   ))}</group>;
}

export function RockInstances({ placements, variant = "plain" }: { placements: EnvironmentPlacement[]; variant?: RockVariant }) {
   if (!placements.length) return null;
   return <SceneAssetBoundary><LoadedRocks variant={variant} placements={placements} /></SceneAssetBoundary>;
}

Object.values(rockModelUrls).forEach((url) => useGLTF.preload(url));

export default function Rock({ id = "rock", variant = "plain", ...props }: EnvironmentModelProps & { variant?: RockVariant }) {
   return <RockInstances variant={variant} placements={[{ id, ...props }]} />;
}
