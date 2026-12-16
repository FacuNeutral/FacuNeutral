import { useEffect, useMemo } from "react";
import { SceneAssetBoundary } from "../../../core/loadingContext";
import { useLoader } from "@react-three/fiber";
import { useAnimations, useGLTF } from "@react-three/drei";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { Box3, Mesh, MeshStandardMaterial, SRGBColorSpace, Texture, TextureLoader, Vector3 } from "three";
import { treeAuxiliaryTextureUrl, treeModelUrl } from "../../../assets/manifest";
import { treeFoliageUniforms } from "../../../state/terrainTextureTuning";
import { useWindMode } from "../../../environment/weather/windMode";
import { treeAnimation, type TreeAnimation } from "./Tree.animations";
import textureUrl from "../../../models/tree/tree-model.jpg?url";
import VegetationInstances from "../../../shared/VegetationInstances";
import type { VegetationMotionProps } from "../../../shared/vegetationMotion";
import type { EnvironmentPlacement } from "../../../shared/environmentModel";
import { peachMaterial, treeLightingMaterial, TREE_MODELS, type TreeVariant } from "./treeModel";

type TreePlacement = EnvironmentPlacement & Omit<VegetationMotionProps, "animation"> & { animation?: TreeAnimation | VegetationMotionProps["animation"] };

const TREE_WIND_STRENGTH_SCALE = 0.4;

/** Use the untouched auxiliary atlas with a brightness-only foliage correction. */
function floweringTreeMaterial(source: MeshStandardMaterial, auxiliary: Texture) {
   const material = source.clone();
   const map = auxiliary.clone();
   map.colorSpace = SRGBColorSpace;
   map.flipY = false;
   if (source.map) {
      map.channel = source.map.channel;
      map.wrapS = source.map.wrapS;
      map.wrapT = source.map.wrapT;
      map.offset.copy(source.map.offset);
      map.repeat.copy(source.map.repeat);
      map.center.copy(source.map.center);
      map.rotation = source.map.rotation;
      map.matrixAutoUpdate = source.map.matrixAutoUpdate;
      map.matrix.copy(source.map.matrix);
   }
   map.needsUpdate = true;
   material.map = map;
   material.onBeforeCompile = (shader) => {
      shader.uniforms.treeDarkGreenLift = treeFoliageUniforms.darkGreenLift;
      shader.fragmentShader = "uniform float treeDarkGreenLift;\n" + shader.fragmentShader
         .replace("#include <common>", `
            #include <common>
            float treeGreenCoverage(vec3 color) {
               // Include muted olive and cooler greens at the leaf margins.
               return smoothstep(0.72, 0.94, color.g / max(color.r, 0.00001))
                  * smoothstep(0.90, 1.12, color.g / max(color.b, 0.00001));
            }
         `)
         .replace("#include <map_fragment>", `
            #include <map_fragment>
            float foliageMask = treeGreenCoverage(diffuseColor.rgb);
            float brightestChannel = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
            float darkestChannel = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
            #ifdef USE_MAP
               // Baked corner shadows can be almost neutral. Nearby foliage
               // recovers them without treating the atlas's red/brown wood as leaves.
               vec2 leafNeighborhood = vec2(0.003);
               float nearbyGreen = max(
                  max(treeGreenCoverage(texture2D(map, vMapUv + vec2(leafNeighborhood.x, 0.0)).rgb),
                      treeGreenCoverage(texture2D(map, vMapUv - vec2(leafNeighborhood.x, 0.0)).rgb)),
                  max(treeGreenCoverage(texture2D(map, vMapUv + vec2(0.0, leafNeighborhood.y)).rgb),
                      treeGreenCoverage(texture2D(map, vMapUv - vec2(0.0, leafNeighborhood.y)).rgb)));
               float neutralShadow = 1.0 - smoothstep(0.12, 0.38,
                  (brightestChannel - darkestChannel) / max(brightestChannel, 0.00001));
               foliageMask = max(foliageMask, nearbyGreen * neutralShadow);
            #endif
            float leafLuminance = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
            float paintedShadow = 1.0 - smoothstep(0.01, 0.22, leafLuminance);
            // Scale all channels equally to preserve hue: dark greens receive
            // a larger lift, while light greens receive only a seven-percent lift.
            // A tiny denominator keeps the darkest edge texels responsive too.
            float leafGain = 1.07 + 0.080 * treeDarkGreenLift * paintedShadow / max(leafLuminance, 0.00001);
            leafGain = min(leafGain, 1.0 / max(brightestChannel, 0.001));
            diffuseColor.rgb *= mix(1.0, leafGain, foliageMask);
         `);
   };
   material.customProgramCacheKey = () => "flowering-tree-auxiliary-brightness-v4";
   return material;
}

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
   return <VegetationInstances geometry={model.geometry} material={material} placements={placements.map((p) => ({ ...p, animation: treeAnimation(p.animation) === "Strong Gusts" ? "strong-wind" : "static" }))} name={`${model.name}-instances`} heightFalloff={false} strengthScale={TREE_WIND_STRENGTH_SCALE} />;
}

function AnimatedTree({ id, position = [0, 0, 0], rotationY = 0, scale = 1, animation, onSelect }: TreePlacement) {
   const { scene, animations } = useGLTF(treeModelUrl);
   const auxiliary = useLoader(TextureLoader, treeAuxiliaryTextureUrl);
   const prepared = useMemo(() => {
      const model = clone(scene);
      const materials = new Map<MeshStandardMaterial, MeshStandardMaterial>();
      const prepareMaterial = (source: MeshStandardMaterial) => {
         if (source.name !== "Tree_Material_Low") return source;
         if (!materials.has(source)) materials.set(source, floweringTreeMaterial(source, auxiliary));
         return materials.get(source)!;
      };
      model.traverse((object) => {
         if (object instanceof Mesh) {
            object.castShadow = object.receiveShadow = false;
            object.material = Array.isArray(object.material)
               ? object.material.map((material) => material instanceof MeshStandardMaterial ? prepareMaterial(material) : material)
               : object.material instanceof MeshStandardMaterial ? prepareMaterial(object.material) : object.material;
         }
      });
      const bounds = new Box3().setFromObject(model);
      const center = bounds.getCenter(new Vector3());
      const factor = 3.8 / (bounds.max.y - bounds.min.y);
      return { model, materials, factor, offset: [-center.x * factor, -bounds.min.y * factor, -center.z * factor] as [number, number, number] };
   }, [scene, auxiliary]);
   useEffect(() => () => { prepared.materials.forEach((material) => { material.map?.dispose(); material.dispose(); }); }, [prepared]);
   const { actions } = useAnimations(animations, prepared.model);
   const wind = useWindMode();
   const clip = wind ? "Strong Gusts" : treeAnimation(animation);
   useEffect(() => {
      const action = actions[clip];
      action?.reset().fadeIn(0.25).play();
      return () => { action?.fadeOut(0.25); };
   }, [actions, clip]);

   return <group name={id} position={position} rotation={[0, rotationY, 0]} scale={scale} onClick={onSelect && ((event) => { event.stopPropagation(); onSelect(id); })}>
      <group position={prepared.offset} scale={prepared.factor}>
         <primitive object={prepared.model} dispose={null} />
      </group>
   </group>;
}

export function TreeInstances({ placements, variant = "apple" }: { placements: TreePlacement[]; variant?: TreeVariant }) {
   if (!placements.length) return null;
   // Each skinned tree needs its own bones and mixer; geometry and textures stay shared.
   if (variant === "apple") return <SceneAssetBoundary>
      {placements.map((placement) => <AnimatedTree key={placement.id} {...placement} />)}
   </SceneAssetBoundary>;
   return <SceneAssetBoundary>
      <TexturedTrees placements={placements} variant={variant} />
   </SceneAssetBoundary>;
}

export default function Tree({ id = "tree", variant = "apple", ...props }: Omit<TreePlacement, "id"> & { id?: string; variant?: TreeVariant }) {
   return <TreeInstances variant={variant} placements={[{ id, ...props }]} />;
}

useGLTF.preload(treeModelUrl);
