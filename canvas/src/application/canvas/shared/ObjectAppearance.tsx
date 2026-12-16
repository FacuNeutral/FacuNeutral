import { useCanvasDebug, debugObjectEnabled } from "../development/debug/debugOptions";
import { CorralHeatContext, OBJECT_TEXTURE_GROUPS, tintCorralHeat } from "../state/terrainTextureTuning";
import type { SceneObject } from "../data/scenarioSchema";
import { useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import { Group, Material, Mesh, Uniform } from "three";
import { tuneTerrainMaterial, type TextureGroup } from "../state/terrainTextureTuning";
import { actorCoverage } from "../state/stagesStore";

/** Shares a type's color uniforms, while keeping cached and instanced source materials untouched. */
function AppearanceContent({ group, children, dissolveActor }: { group: TextureGroup; children: ReactNode; dissolveActor?: boolean }) {
   const root = useRef<Group>(null);
   const sweep = useRef<(() => void) | null>(null);
   const heat = useContext(CorralHeatContext);
   const coverage = useMemo(() => new Uniform(1), []);
   const preparation = useMemo(() => ({ prepareLoadingAppearance: () => sweep.current?.() }), []);
   useEffect(() => {
      const materials = new Map<Material, Material>();
      const owned = new Set<Material>();
      const originals = new Map<Mesh, Material | Material[]>();
      const prepare = (source: Material) => {
         if (owned.has(source) || source.userData.labPreview) return source;
         let material = materials.get(source);
         if (!material) {
            material = source.clone();
            // Three.js cloning does not copy custom shader hooks (including vegetation wind).
            material.onBeforeCompile = source.onBeforeCompile;
            material.customProgramCacheKey = source.customProgramCacheKey;
            const materialGroup = source.userData.textureGroup;
            if (materialGroup !== "water") tuneTerrainMaterial(material, materialGroup === "supply-metal" || materialGroup === "enclosure-metal" || materialGroup === "enclosure" ? materialGroup : group);
            if (dissolveActor) {
               const compile = material.onBeforeCompile;
               const cacheKey = material.customProgramCacheKey();
               material.alphaHash = true;
               material.customProgramCacheKey = () => `${cacheKey}:story-actor:${source.alphaHash}`;
               material.onBeforeCompile = function (shader, renderer) {
                  compile.call(this, shader, renderer);
                  shader.uniforms.storyActorCoverage = coverage;
                  shader.fragmentShader = shader.fragmentShader.replace("#include <alphahash_pars_fragment>",
                     "#include <alphahash_pars_fragment>\nuniform float storyActorCoverage;").replace("#include <alphahash_fragment>",
                     source.alphaHash
                        ? "if (diffuseColor.a * storyActorCoverage < getAlphaHashThreshold(vPosition)) discard;"
                        : "if (storyActorCoverage < 1.0 && diffuseColor.a * storyActorCoverage < getAlphaHashThreshold(vPosition)) discard;");
               };
            }
            if (heat) tintCorralHeat(material, heat);
            materials.set(source, material);
            owned.add(material);
         }
         return material;
      };
      const apply = () => root.current?.traverse((node) => {
         if (!(node instanceof Mesh) || node.userData.labEdge) return;
         const current = node.material;
         const list = Array.isArray(current) ? current : [current];
         if (list.every((material) => owned.has(material) || material.userData.labPreview)) return;
         originals.set(node, current);
         node.material = Array.isArray(current) ? current.map(prepare) : prepare(current);
      });
      sweep.current = apply;
      apply();
      return () => {
         sweep.current = null;
         originals.forEach((original, mesh) => {
            const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            if (list.every((material) => owned.has(material))) mesh.material = original;
         });
         owned.forEach((material) => material.dispose());
      };
   }, [group, coverage, dissolveActor, heat]);
   // Discover models mounted later by Suspense, without rebuilding materials on slider changes.
   const elapsed = useRef(0);
   useFrame((_, delta) => {
      if (dissolveActor) coverage.value = actorCoverage();
      elapsed.current += delta;
      if (elapsed.current < 0.1) return;
      elapsed.current = 0;
      sweep.current?.();
   });
   return <group ref={root} userData={preparation}>{children}</group>;
}

export default function ObjectAppearance(props: { group: TextureGroup; children: ReactNode; dissolveActor?: boolean }) {
   const debug = useCanvasDebug();
   const type = props.group === "rock-moss" ? "rock" : props.group === "enclosure-metal" ? "enclosure" : props.group === "supply-metal" ? "supply-system" : props.group;
   if (debug && (OBJECT_TEXTURE_GROUPS as readonly string[]).includes(type) && !debugObjectEnabled(debug, type as SceneObject["object"])) return null;
   return <AppearanceContent {...props} />;
}
