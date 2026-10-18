import { Suspense, useMemo } from "react";
import { useGLTF, useFBX } from "@react-three/drei";
import { Box3, Mesh, MeshStandardMaterial, Vector3, type Object3D } from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { environmentalModelUrls } from "../../../assets/manifest";
import EnvironmentInstances from "../../../shared/EnvironmentInstances";
import type { EnvironmentModel, EnvironmentModelProps, EnvironmentPlacement } from "../../../shared/environmentModel";
import type { EnvironmentalPropType } from "../../../data/scenarioSchema";

const preparedModels = new WeakMap<Object3D, EnvironmentModel[]>();

function prepareObjectModels(root: Object3D, type: EnvironmentalPropType): EnvironmentModel[] {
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
         name: `${type}-${models.length}`,
         geometry,
         material: standardMaterial,
         source: environmentalModelUrls[type],
      });
   });

   preparedModels.set(root, models);
   return models;
}

function LoadedGLBProp({ placements, type }: { placements: EnvironmentPlacement[]; type: "bags-chest" | "feathers-bag" | "rack" | "tools" }) {
   const { scene } = useGLTF(
      environmentalModelUrls[type],
      true,
      true,
      (loader) => loader.setMeshoptDecoder(MeshoptDecoder)
   );
   const parts = useMemo(() => prepareObjectModels(scene, type), [scene, type]);

   return (
      <group dispose={null}>
         {parts.map((model) => (
            <EnvironmentInstances key={model.name} model={model} placements={placements} />
         ))}
      </group>
   );
}

function LoadedFBXProp({ placements, type }: { placements: EnvironmentPlacement[]; type: "chicken-cage" | "straw-stack" }) {
   const fbx = useFBX(environmentalModelUrls[type]);
   const parts = useMemo(() => prepareObjectModels(fbx, type), [fbx, type]);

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
   placements,
}: {
   type: EnvironmentalPropType;
   placements: EnvironmentPlacement[];
}) {
   if (!placements.length) return null;
   const isFbx = type === "chicken-cage" || type === "straw-stack";

   return (
      <Suspense fallback={null}>
         {isFbx ? (
            <LoadedFBXProp type={type as "chicken-cage" | "straw-stack"} placements={placements} />
         ) : (
            <LoadedGLBProp type={type as "bags-chest" | "feathers-bag" | "rack" | "tools"} placements={placements} />
         )}
      </Suspense>
   );
}

export default function EnvironmentalProp({
   id,
   type,
   ...props
}: EnvironmentModelProps & { type: EnvironmentalPropType }) {
   return <EnvironmentalPropInstances type={type} placements={[{ id: id ?? type, ...props }]} />;
}
