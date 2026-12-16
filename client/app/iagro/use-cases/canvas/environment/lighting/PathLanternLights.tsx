import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { AdditiveBlending, Frustum, InstancedBufferAttribute, InstancedMesh, Matrix4, Object3D, PlaneGeometry, PointLight, ShaderMaterial, Sphere, Vector3 } from "three";
import { useCanvasDebug, debugEffectEnabled, debugObjectEnabled } from "../../development/debug/debugOptions";
import type { EnvironmentPlacement } from "../../shared/environmentModel";
import type { Scenario } from "../../data/scenarioSchema";
import { scenarioSurface } from "../../scene/terrain/terrainSurface";
import { resolveTimeOfDay } from "./timeOfDay";

type LanternPlacement = EnvironmentPlacement & { lightIntensity?: number };
const REAL_LIGHT_LIMIT = 4;
const POOL_RADIUS = 2.4;
const poolVertex = /* glsl */ `
attribute vec3 aHeight0, aHeight1, aHeight2;
attribute vec3 aSupport0, aSupport1, aSupport2;
attribute float aIntensity;
varying vec2 vPool;
varying float vSupported, vIntensity;
float column(vec3 row, float x) {
   return x < -0.25 ? row.x : x < 0.25 ? row.y : row.z;
}
void main() {
   vec3 heights = position.z < -0.25 ? aHeight0 : position.z < 0.25 ? aHeight1 : aHeight2;
   vec3 support = position.z < -0.25 ? aSupport0 : position.z < 0.25 ? aSupport1 : aSupport2;
   vec3 p = vec3(position.x, column(heights, position.x), position.z);
   vPool = position.xz * 2.0;
   vSupported = column(support, position.x);
   vIntensity = aIntensity;
   gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
}
`;
const poolFragment = /* glsl */ `
uniform float uStrength;
varying vec2 vPool;
varying float vSupported, vIntensity;
void main() {
   float radial = 1.0 - smoothstep(0.05, 1.0, length(vPool));
   float alpha = radial * radial * uStrength * vIntensity;
   if (vSupported < 0.99 || alpha < 0.001) discard;
   gl_FragColor = vec4(vec3(1.0, 0.63, 0.23), alpha);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
}
`;

/** All lamps share one instanced, unlit ground pool draw; only four illuminate nearby objects. */
function LanternLightContent({ placements, hour, intensity, scene }: {
   placements: LanternPlacement[]; hour: number; intensity: number; scene?: Scenario;
}) {
   const lights = useRef<(PointLight | null)[]>([]);
   const night = resolveTimeOfDay(hour).stars;
   const resources = useMemo(() => {
      const geometry = new PlaneGeometry(1, 1, 2, 2);
      geometry.rotateX(-Math.PI / 2);
      for (const name of ["aHeight", "aSupport"]) for (let row = 0; row < 3; row++)
         geometry.setAttribute(`${name}${row}`, new InstancedBufferAttribute(new Float32Array(placements.length * 3), 3));
      geometry.setAttribute("aIntensity", new InstancedBufferAttribute(new Float32Array(placements.length), 1));
      const material = new ShaderMaterial({
         vertexShader: poolVertex, fragmentShader: poolFragment,
         uniforms: { uStrength: { value: 0 } },
         transparent: true, blending: AdditiveBlending, depthWrite: false,
         polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      });
      const mesh = new InstancedMesh(geometry, material, placements.length);
      mesh.name = "lantern-ground-light-pools";
      mesh.raycast = () => {};
      const updatePlacements = (entries: LanternPlacement[], terrain: Scenario | null) => {
         const transform = new Object3D();
         entries.forEach(({ position = [0, 0, 0], scale = 1, lightIntensity = 1 }, i) => {
            const radius = POOL_RADIUS * scale;
            transform.position.set(position[0], 0, position[2]);
            transform.scale.set(radius * 2, 1, radius * 2);
            transform.updateMatrix();
            mesh.setMatrixAt(i, transform.matrix);
            for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) {
               const x = position[0] + (col - 1) * radius, z = position[2] + (row - 1) * radius;
               const ground = terrain ? scenarioSurface(terrain, x, z) : { height: 0, supportsObjects: true };
               (geometry.getAttribute(`aHeight${row}`) as InstancedBufferAttribute).setComponent(i, col, ground.height + 0.018);
               (geometry.getAttribute(`aSupport${row}`) as InstancedBufferAttribute).setComponent(i, col, ground.supportsObjects ? 1 : 0);
            }
            (geometry.getAttribute("aIntensity") as InstancedBufferAttribute).setX(i, lightIntensity);
         });
         mesh.instanceMatrix.needsUpdate = true;
         for (const attribute of Object.values(geometry.attributes)) if (attribute instanceof InstancedBufferAttribute) attribute.needsUpdate = true;
         // Heights live in shader attributes, so the bounds must include the sampled relief.
         mesh.computeBoundingBox();
         mesh.boundingBox!.min.y = Math.min(0, ...Array.from({ length: 3 }, (_, row) => Math.min(...(geometry.getAttribute(`aHeight${row}`).array as Float32Array))));
         mesh.boundingBox!.max.y = Math.max(0, ...Array.from({ length: 3 }, (_, row) => Math.max(...(geometry.getAttribute(`aHeight${row}`).array as Float32Array))));
         mesh.boundingSphere = mesh.boundingBox!.getBoundingSphere(new Sphere());
      };
      const setStrength = (value: number) => { material.uniforms.uStrength.value = value; };
      return { geometry, material, mesh, updatePlacements, setStrength };
   }, [placements.length]);
   const { terrainCells, tiles, bounds, relief, seed, terrainStyle, undulation } = scene ?? {};
   useLayoutEffect(() => {
      const terrain = scene ? { terrainCells, tiles, bounds, relief, seed, terrainStyle, undulation } as Scenario : null;
      resources.updatePlacements(placements, terrain);
   }, [placements, resources, scene, terrainCells, tiles, bounds, relief, seed, terrainStyle, undulation]);
   useEffect(() => () => { resources.mesh.dispose(); resources.geometry.dispose(); resources.material.dispose(); }, [resources]);
   useEffect(() => { resources.setStrength(intensity * (0.008 + night * 0.10)); }, [resources, intensity, night]);
   const selection = useRef({ elapsed: Infinity, frustum: new Frustum(), projection: new Matrix4(), sphere: new Sphere(), point: new Vector3() });
   useFrame(({ camera }, delta) => {
      const selector = selection.current;
      selector.elapsed += delta;
      if (selector.elapsed < 0.25) return;
      selector.elapsed = 0;
      selector.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      selector.frustum.setFromProjectionMatrix(selector.projection);
      const candidates = placements.flatMap((placement) => {
         const [x, y, z] = placement.position ?? [0, 0, 0], scale = placement.scale ?? 1;
         if ((placement.lightIntensity ?? 1) <= 0) return [];
         selector.sphere.center.set(x, y + 0.42 * scale, z); selector.sphere.radius = 4 * scale;
         if (!selector.frustum.intersectsSphere(selector.sphere)) return [];
         selector.point.copy(selector.sphere.center).project(camera);
         return [{ placement, score: selector.point.x ** 2 + selector.point.y ** 2 }];
      }).sort((a, b) => a.score - b.score);
      lights.current.forEach((light, i) => {
         if (!light) return;
         const placement = candidates[i]?.placement;
         if (!placement) { light.intensity = 0; return; }
         const [x, y, z] = placement.position ?? [0, 0, 0], scale = placement.scale ?? 1;
         light.position.set(x, y + 0.42 * scale, z);
         light.distance = 4 * scale;
         light.intensity = (4 + night * 10) * intensity * (placement.lightIntensity ?? 1) * (0.08 + night * 0.92);
      });
   });
   return <>
      <primitive object={resources.mesh} dispose={null} />
      {Array.from({ length: REAL_LIGHT_LIMIT }, (_, i) => <pointLight key={i} ref={light => { lights.current[i] = light; }} color="#ffd08a" intensity={0} decay={2} castShadow={false} />)}
   </>;
}

export default function PathLanternLights({ placements, hour, intensity = 1, scene }: {
   placements: LanternPlacement[]; hour: number; intensity?: number; scene?: Scenario;
}) {
   const debug = useCanvasDebug();
   if (!placements.length || intensity <= 0 || !debugEffectEnabled(debug, "lanternLights") || (debug && !debugObjectEnabled(debug, "path-lantern"))) return null;
   return <LanternLightContent placements={placements} hour={hour} intensity={intensity} scene={scene} />;
}
