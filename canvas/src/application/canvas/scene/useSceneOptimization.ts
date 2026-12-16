import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { BufferGeometry, Material, Mesh, Texture } from "three";
import type { Scenario, SceneObject } from "../data/scenarioSchema";
import { sceneBounds } from "./terrain/sceneBounds";
import { containsCell, DEFAULT_OPTIMIZATION, functionalBounds, isFunctionalObjectSupported, isProtectedObject, optimizationPolicy, protectedBounds } from "./optimization";
import { useQuickRenderSettings } from "../state/quickRenderSettings";

/** Runtime actors and lighting do not invalidate the farm's expensive static geometry. */
export function useGeometryScene(scene: Scenario) {
   const layout = JSON.stringify(scene.objects.filter(object => !["chicken", "duck", "farmer"].includes(object.object))
      .map(({ id, object, variant, position, rotation, size, free }) => ({ id, object, variant, position, rotation, size, free })));
   // Only terrain and structural edits invalidate geometry. Runtime objects still
   // render from the live scene supplied separately to EditorModels.
   // eslint-disable-next-line react-hooks/exhaustive-deps
   return useMemo(() => scene, [scene.id, scene.tiles, scene.bounds, scene.terrainCells, scene.ground, scene.relief, scene.seed,
      scene.undulation, scene.terrainStyle, scene.gap, scene.stones, scene.pathStones, scene.stoneBorder,
      scene.baseBgOffset, scene.baseBgThickness, scene.optimization, scene.penLitter, scene.lanterns, scene.puddles, scene.hailZones, layout]);
}

/** Runs only in complete scenarios, never in isolated model previews. */
export function useSceneOptimization(scene: Scenario) {
   const settings = scene.optimization ?? DEFAULT_OPTIMIZATION;
   const sceneMode = useQuickRenderSettings(state => state.sceneMode);
   const sceneOverride = useQuickRenderSettings(state => state.sceneOverride);
   const policy = optimizationPolicy(sceneMode === "functional" ? "full-zoom" : sceneOverride ? "full-view" : settings.mode);
   const full = useMemo(() => sceneBounds({ tiles: scene.tiles, bounds: scene.bounds }), [scene.tiles, scene.bounds]);
   const keep = useMemo(() => sceneMode === "functional" ? functionalBounds(scene) : protectedBounds(scene), [scene, sceneMode]);
   const reduced = policy.reduced;
   const terrainBounds = reduced ? keep : full;
   const renderedScene = useMemo(() => reduced ? { ...scene, bounds: terrainBounds } : scene, [scene, terrainBounds, reduced]);
   const borderScene = useMemo(() => {
      if (!reduced) return scene;
      const terrainCells = { ...scene.terrainCells };
      for (let z = full.minZ; z <= full.maxZ; z++) for (let x = full.minX; x <= full.maxX; x++) {
         if (!containsCell(terrainBounds, x, z)) terrainCells[`${x},${z}`] = { ...terrainCells[`${x},${z}`], present: false };
      }
      return { ...scene, terrainCells };
   }, [scene, full, terrainBounds, reduced]);
   return { renderedScene, borderScene, reduced, functional: sceneMode === "functional", keep, terrainBounds, showOutlines: policy.outlines, color: settings.lineColor, lineWidth: settings.lineWidth };
}

/** Dispose only resources no longer referenced by any mounted mesh. CPU asset caches stay intact. */
export function useOptimizationResidency(revision: unknown) {
   const scene = useThree(s => s.scene);
   const previous = useRef({ geometries: new Set<BufferGeometry>(), textures: new Set<Texture>() });
   const collect = () => {
      const current = { geometries: new Set<BufferGeometry>(), textures: new Set<Texture>() };
      const visitedMaterials = new Set<Material>();
      scene.traverse(node => {
         if (!(node instanceof Mesh)) return;
         current.geometries.add(node.geometry);
         const materials: Material[] = Array.isArray(node.material) ? node.material : [node.material];
         for (const material of materials) {
            if (visitedMaterials.has(material)) continue;
            visitedMaterials.add(material);
            for (const value of Object.values(material)) {
               if (value instanceof Texture && !value.isRenderTargetTexture) current.textures.add(value);
            }
         }
      });
      for (const geometry of previous.current.geometries) if (!current.geometries.has(geometry)) geometry.dispose();
      for (const texture of previous.current.textures) if (!current.textures.has(texture)) texture.dispose();
      previous.current = current;
   };
   useEffect(collect, [scene, revision]);
   const inventory = useRef("");
   useFrame(({ gl }) => {
      const signature = `${gl.info.memory.geometries}:${gl.info.memory.textures}`;
      if (inventory.current === signature) return;
      inventory.current = signature;
      // Late-loaded assets enter the inventory without traversing a stable scene every frame.
      collect();
   });
}

export function partitionOptimizedObjects(objects: SceneObject[], optimization: ReturnType<typeof useSceneOptimization>) {
   const solid: SceneObject[] = [], outlined: SceneObject[] = [];
   for (const object of objects) {
      if (optimization.functional && !isFunctionalObjectSupported(object, optimization.renderedScene)) continue;
      if (!optimization.reduced || isProtectedObject(object, optimization.keep)) solid.push(object);
      else if (optimization.showOutlines) outlined.push(object);
   }
   return { solid, outlined };
}
