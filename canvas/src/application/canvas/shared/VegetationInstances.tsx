import { useCanvasDebug, debugEffectEnabled } from "../development/debug/debugOptions";
import { useEffect, useLayoutEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { DynamicDrawUsage, Float32BufferAttribute, InstancedBufferAttribute, InstancedMesh, MeshDepthMaterial, MeshDistanceMaterial, Object3D, RGBADepthPacking } from "three";
import type { BufferGeometry, Material, MeshStandardMaterial } from "three";
import type { EnvironmentPlacement } from "./environmentModel";
import type { VegetationMotionProps } from "./vegetationMotion";
import { useWindMode } from "../environment/weather/windMode";
import { MAX_WIND_INTENSITY, STATIC_WIND_STRENGTH, vegetationStrength } from "./vegetationMotion";

type VegetationPlacement = EnvironmentPlacement & VegetationMotionProps;

// Peak displacement is at most 1.45 times the selected strength.
const WIND_BOUNDS_MARGIN = STATIC_WIND_STRENGTH * MAX_WIND_INTENSITY * 1.5;

/** Bend the upper foliage while keeping the root fixed, including in shadow passes. */
const WIND_SHADER = `
uniform float vegetationTime;
uniform float vegetationHeight;
uniform float vegetationHeightFalloff;
attribute float vegetationStrength;
attribute float vegetationWeight;
vec2 vegetationBend(float y) {
   float h = max(y, 0.0) / vegetationHeight;
   float phase = instanceMatrix[3].x * 0.71 + instanceMatrix[3].z * 0.93;
   float t = vegetationTime;
   float gust = 0.65 + 0.35 * sin(t * 0.63 + phase * 0.4);
   float sway = sin(t * 1.65 + phase) * 0.65 + sin(t * 2.73 + phase * 1.7) * 0.25;
   float flutter = sin(t * 4.1 + phase + h * 3.0) * 0.10;
   vec2 direction = vec2(0.89, 0.46);
   // Convert the shared world wind direction into this instance's local space.
   vec2 localDirection = vec2(dot(instanceMatrix[0].xz, direction), dot(instanceMatrix[2].xz, direction));
   localDirection /= max(length(instanceMatrix[0].xyz), 0.001);
   float falloff = mix(1.0, h * h, vegetationHeightFalloff);
   float bend = (0.45 + gust * sway + flutter) * vegetationStrength * vegetationHeight * falloff;
   return localDirection * bend * vegetationWeight;
}
`;

export default function VegetationInstances({ geometry, material, placements, name, heightFalloff = true, strengthScale = 1, windScale = 1, breezeScale = 1, interactive = true }: {
   geometry: BufferGeometry;
   material: MeshStandardMaterial;
   placements: VegetationPlacement[];
   name: string;
   /** Trees provide their own spatial trunk mask so low branches also sway. */
   heightFalloff?: boolean;
   /** Scale wind amplitude for this model, including its baseline breeze. */
   strengthScale?: number;
   /** Scales the default breeze (outside windy mode) for this model. */
   breezeScale?: number;
   /** Scales the global windy-mode amplitude for this model. */
   windScale?: number;
   /** Non-interactive batches are skipped by pointer raycasting. */
   interactive?: boolean;
}) {
   const debug = useCanvasDebug();
   const windy = useWindMode();
   const count = placements.length;
   const resources = useMemo(() => {
      const animatedGeometry = geometry.clone();
      if (!animatedGeometry.hasAttribute("vegetationWeight")) {
         animatedGeometry.setAttribute("vegetationWeight", new Float32BufferAttribute(new Float32Array(animatedGeometry.getAttribute("position").count).fill(1), 1));
      }
      animatedGeometry.computeBoundingBox();
      const height = Math.max(0.01, animatedGeometry.boundingBox!.max.y);
      const strengths = new InstancedBufferAttribute(new Float32Array(count).fill(STATIC_WIND_STRENGTH * strengthScale * breezeScale), 1).setUsage(DynamicDrawUsage);
      animatedGeometry.setAttribute("vegetationStrength", strengths);
      animatedGeometry.boundingBox!.expandByScalar(height * WIND_BOUNDS_MARGIN * strengthScale);
      animatedGeometry.computeBoundingSphere();
      animatedGeometry.boundingSphere!.radius += height * WIND_BOUNDS_MARGIN * strengthScale;
      const uniforms = { vegetationTime: { value: 0 }, vegetationHeight: { value: height }, vegetationHeightFalloff: { value: heightFalloff ? 1 : 0 } };
      const surface = material.clone();
      const baseCompile = material.onBeforeCompile;
      const baseCacheKey = material.customProgramCacheKey();
      const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
      const distance = new MeshDistanceMaterial();
      const applyWind = (target: Material, normals = false) => {
         target.onBeforeCompile = (shader, renderer) => {
            if (normals) baseCompile.call(material, shader, renderer);
            Object.assign(shader.uniforms, uniforms);
            shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>\n${WIND_SHADER}`)
               .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.xz += vegetationBend(position.y);");
            if (normals) shader.vertexShader = shader.vertexShader.replace("#include <beginnormal_vertex>", `
               #include <beginnormal_vertex>
               vec2 slope = (vegetationBend(position.y + 0.001) - vegetationBend(position.y)) / 0.001;
               objectNormal.y -= dot(slope, objectNormal.xz);
            `);
         };
         target.customProgramCacheKey = () => `vegetation-wind-v2-${normals}-${normals ? baseCacheKey : "shadow"}`;
      };
      applyWind(surface, true);
      applyWind(depth);
      applyWind(distance);
      const mesh = new InstancedMesh(animatedGeometry, surface, count);
      mesh.name = name;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.customDepthMaterial = depth;
      mesh.customDistanceMaterial = distance;
      const updatePlacements = (entries: VegetationPlacement[]) => {
         mesh.userData.placementIds = entries.map(({ id }) => id);
         const transform = new Object3D();
         entries.forEach(({ position = [0, 0, 0], rotationY = 0, scale = 1 }, index) => {
            transform.position.set(...position);
            transform.rotation.set(0, rotationY, 0);
            transform.scale.setScalar(scale);
            transform.updateMatrix();
            mesh.setMatrixAt(index, transform.matrix);
         });
         mesh.instanceMatrix.needsUpdate = true;
         mesh.computeBoundingSphere();
      };
      if (!interactive) mesh.raycast = () => {};
      const motion = { entries: undefined as VegetationPlacement[] | undefined, wind: null as number | null, settled: false };
      const advance = (delta: number, entries: VegetationPlacement[], globalWind: number | null) => {
         uniforms.vegetationTime.value += delta;
         if (motion.settled && motion.entries === entries && motion.wind === globalWind) return;
         motion.entries = entries;
         motion.wind = globalWind;
         const blend = 1 - Math.exp(-delta * 3);
         const globalTarget = globalWind === null ? null : Math.fround(vegetationStrength("strong-wind", globalWind) * strengthScale * windScale);
         let changed = false;
         motion.settled = true;
         entries.forEach(({ animation, windIntensity }, index) => {
            const target = globalTarget ?? Math.fround(vegetationStrength(animation, windIntensity) * strengthScale * breezeScale);
            const current = strengths.getX(index);
            const difference = target - current;
            // Finish the easing before Float32 rounding can stall its last steps.
            const next = Math.abs(difference) <= 0.00001 ? target : Math.fround(current + difference * blend);
            if (next !== current) {
               strengths.setX(index, next);
               changed = true;
            }
            if (next !== target) motion.settled = false;
         });
         if (changed) strengths.needsUpdate = true;
      };
      const stop = () => { strengths.array.fill(0); strengths.needsUpdate = true; motion.settled = false; };
      return { mesh, animatedGeometry, surface, depth, distance, updatePlacements, advance, stop };
   }, [geometry, material, count, name, heightFalloff, strengthScale, windScale, breezeScale, interactive]);

   useLayoutEffect(() => resources.updatePlacements(placements), [placements, resources]);

   useEffect(() => () => {
      resources.mesh.dispose();
      resources.animatedGeometry.dispose();
      resources.surface.dispose();
      resources.depth.dispose();
      resources.distance.dispose();
   }, [resources]);

   const windEnabled = debugEffectEnabled(debug, "wind");
   useLayoutEffect(() => { if (!windEnabled) resources.stop(); }, [resources, windEnabled]);
   useFrame((_, delta) => { if (windEnabled) resources.advance(delta, placements, windy?.vegetation ?? null); });

   if (!count) return null;
   return <primitive object={resources.mesh} dispose={null} onClick={(event: { instanceId?: number; stopPropagation: () => void }) => {
      const placement = event.instanceId === undefined ? undefined : placements[event.instanceId];
      if (placement?.onSelect) {
         event.stopPropagation();
         placement.onSelect(placement.id);
      }
   }} />;
}
