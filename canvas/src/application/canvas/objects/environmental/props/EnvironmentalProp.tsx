import { useMemo } from "react";
import { SceneAssetBoundary } from "../../../core/loadingContext";
import { useGLTF, useFBX } from "@react-three/drei";
import { Box3, Mesh, MeshStandardMaterial, Vector3, type Object3D } from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { environmentalModelUrls } from "../../../assets/manifest";
import EnvironmentInstances from "../../../shared/EnvironmentInstances";
import type { EnvironmentModel, EnvironmentModelProps, EnvironmentPlacement } from "../../../shared/environmentModel";
import type { EnvironmentalPropType } from "../../../data/scenarioSchema";

import { FanInstances, type FanPlacement } from "../../primary/fan/Fan";
import { STORAGE_MODELS } from "./storageModels";

const preparedModels = new WeakMap<Object3D, EnvironmentModel[]>();

function prepareObjectModels(root: Object3D, key: string, sourceUrl: string): EnvironmentModel[] {
   const cached = preparedModels.get(root);
   if (cached) return cached;
   root.updateMatrixWorld(true);
   const bounds = new Box3().setFromObject(root);
   const center = bounds.getCenter(new Vector3());
   const height = bounds.max.y - bounds.min.y;
   const scale = height > 0 ? 1 / height : 1;
   const models: EnvironmentModel[] = [];

   root.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      const geometry = node.geometry.clone();
      if (key === "tools-02") {
         // This FBX contains zero-length normals that poison the post-processing buffers.
         // Rebuild only those normals, preserving the authored shading elsewhere.
         const authoredNormals = geometry.getAttribute("normal")?.clone();
         geometry.computeVertexNormals();
         const normals = geometry.getAttribute("normal");
         if (authoredNormals) {
            for (let i = 0; i < normals.count; i++) {
               const x = authoredNormals.getX(i), y = authoredNormals.getY(i), z = authoredNormals.getZ(i);
               if (x * x + y * y + z * z > 0) normals.setXYZ(i, x, y, z);
            }
         }
      }
      geometry.applyMatrix4(node.matrixWorld);
      // Center along X/Z and ground the bottom at Y = 0
      geometry.translate(-center.x, -bounds.min.y, -center.z);
      geometry.scale(scale, scale, scale);
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();

      let material = node.material;
      if (Array.isArray(material)) material = material[0];
      const standardMaterial = material instanceof MeshStandardMaterial
         ? material
         : new MeshStandardMaterial({
              map: (material as { map?: any })?.map ?? null,
              roughness: 0.8,
              metalness: 0.1,
           });

      models.push({
         name: `${key}-${models.length}`,
         geometry,
         material: standardMaterial,
         source: sourceUrl,
      });
   });

   preparedModels.set(root, models);
   return models;
}

function LoadedGLBProp({
   placements,
   modelKey,
   url,
}: {
   placements: FanPlacement[];
   modelKey: string;
   url: string;
}) {
   const { scene } = useGLTF(
      url,
      true,
      true,
      (loader) => loader.setMeshoptDecoder(MeshoptDecoder)
   );
   const parts = useMemo(() => prepareObjectModels(scene, modelKey, url), [scene, modelKey, url]);

   return (
      <group dispose={null}>
         {parts.map((model) => (
            <EnvironmentInstances key={model.name} model={model} placements={placements} />
         ))}
      </group>
   );
}

function LoadedFBXProp({
   placements,
   modelKey,
   url,
}: {
   placements: FanPlacement[];
   modelKey: string;
   url: string;
}) {
   const fbx = useFBX(url);
   const parts = useMemo(() => prepareObjectModels(fbx, modelKey, url), [fbx, modelKey, url]);

   return (
      <group dispose={null}>
         {parts.map((model) => (
            <EnvironmentInstances key={model.name} model={model} placements={placements} />
         ))}
      </group>
   );
}

export function EnvironmentalPropInstances({
   type,
   variant,
   placements,
}: {
   type: EnvironmentalPropType;
   variant?: string;
   placements: FanPlacement[];
}) {
   if (!placements.length) return null;

   if (type === "fan") return <FanInstances placements={placements} />;
   if (type === "bags-chest" || type === "chicken-cage" || type === "rack") {
      return <EnvironmentInstances model={STORAGE_MODELS[type]} placements={placements} />;
   }

   if (type === "tools") {
      const isVariant2 = variant === "tools-02";
      const modelKey = isVariant2 ? "tools-02" : "tools-01";
      const url = isVariant2 ? environmentalModelUrls["tools-02"] : environmentalModelUrls["tools-01"];
      return (
         <SceneAssetBoundary>
            {isVariant2 ? (
               <LoadedFBXProp modelKey={modelKey} url={url} placements={placements} />
            ) : (
               <LoadedGLBProp modelKey={modelKey} url={url} placements={placements} />
            )}
         </SceneAssetBoundary>
      );
   }

   const isFbx = type === "straw-stack";
   const url = environmentalModelUrls[type as keyof typeof environmentalModelUrls];

   return (
      <SceneAssetBoundary>
         {isFbx ? (
            <LoadedFBXProp modelKey={type} url={url} placements={placements} />
         ) : (
            <LoadedGLBProp modelKey={type} url={url} placements={placements} />
         )}
      </SceneAssetBoundary>
   );
}

export default function EnvironmentalProp({
   id,
   type,
   variant,
   ...props
}: EnvironmentModelProps & { type: EnvironmentalPropType; variant?: string }) {
   return <EnvironmentalPropInstances type={type} variant={variant} placements={[{ id: id ?? type, ...props }]} />;
}
