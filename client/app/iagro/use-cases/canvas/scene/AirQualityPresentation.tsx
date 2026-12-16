/* eslint-disable react-hooks/immutability -- R3F owns mutable Three.js instances and uniforms. */
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { DynamicDrawUsage, MathUtils, Matrix4, OrthographicCamera, Uniform, Vector3, type InstancedMesh, type MeshStandardMaterial, type PlaneGeometry, type ShaderMaterial } from "three";
import type { OrbitControls } from "three-stdlib";
import { dashboard } from "../../dashboard/config/dashboard";
import type { SceneObject } from "../data/scenarioSchema";
import type { Stage } from "../data/stageSchema";
import { useStages } from "../state/stagesStore";
import { useLoadingSession, useScenePreparing } from "../core/loadingContext";
import { INITIAL_ZOOM } from "../core/CanvasViewport";
import type { CorralLayout } from "./assemblies/corralLayout";
import { DEFAULT_HOUSE_ROOM, useHouseInterior } from "../state/houseInterior";
import { useQuickRenderSettings } from "../state/quickRenderSettings";
import { CorralHeatContext, type CorralHeatUniforms } from "../state/terrainTextureTuning";
import { sandboxDimensions } from "./config/sandboxSizing";
import { SimulationContext } from "./simulation/simulationContext";
import { isBird } from "./simulation/stageRuntime";

const { coolingSeconds } = dashboard.simulation.air;
const pulseSeconds = 1.9;

const heatVertex = /* glsl */ `
   varying vec2 heatUv;

   void main() {
      heatUv = uv;
      vec4 center = modelViewMatrix * instanceMatrix[3];
      gl_Position = projectionMatrix * (center + vec4(position.xy, 0.0, 0.0));
   }
`;

const heatFragment = /* glsl */ `
   uniform float heatOpacity;
   uniform float heatMotion;
   varying vec2 heatUv;

   void main() {
      vec2 p = heatUv;
      float side = step(0.5, p.x);
      float y = p.y - 0.1 * side;
      float zigzag = 1.0 - 4.0 * abs(fract(y * 1.65 - heatMotion + 0.1) - 0.5);
      float sway = 1.0 - 4.0 * abs(fract(heatMotion + side * 0.28) - 0.5);
      float offset = p.x - mix(0.30, 0.70, side) - zigzag * 0.105 - sway * 0.028;
      float edge = fwidth(p.x) + 0.76 * fwidth(p.y);
      float stroke = 1.0 - smoothstep(0.050, 0.050 + edge, abs(offset));
      float core = 1.0 - smoothstep(0.013, 0.013 + edge, abs(offset));
      stroke *= smoothstep(0.09, 0.17, y) * (1.0 - smoothstep(0.76, 0.84, y));
      gl_FragColor = vec4(mix(vec3(0.30, 0.013, 0.012), vec3(1.25, 0.061, 0.038), core), stroke * heatOpacity);
      #include <colorspace_fragment>
   }
`;

interface HeatProps { cooling: boolean; objects: readonly SceneObject[] }

export function AirQualityHeat(props: HeatProps) {
   const enabled = useQuickRenderSettings(state => state.effectsMode === "full");
   const active = useStages(state => !props.cooling || state.elapsed < coolingSeconds);
   const heat = useContext(CorralHeatContext);
   return enabled && active && heat ? <CorralHeatEffects {...props} heat={heat} /> : null;
}

function CorralHeatEffects({ cooling, objects, heat }: HeatProps & { heat: CorralHeatUniforms }) {
   const simulation = useContext(SimulationContext);
   const marks = useRef<InstancedMesh>(null);
   const markMaterial = useRef<ShaderMaterial>(null);
   const pulseTime = useRef(0);
   const [matrix] = useState(() => new Matrix4());
   const [uniforms] = useState(() => ({ heatOpacity: new Uniform(0), heatMotion: new Uniform(0) }));
   const [reducedMotion] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)"));
   const markHeights = useMemo(() => new Map(objects.filter(isBird)
      .map(object => [object.id, object.position[1] + sandboxDimensions(object).height * object.size + .15])), [objects]);
   useLayoutEffect(() => {
      if (marks.current) {
         marks.current.count = 0;
         marks.current.instanceMatrix.setUsage(DynamicDrawUsage);
      }
      return () => { heat.structure.value = 0; heat.contents.value = 0; heat.grid.value = 0; };
   }, [heat, markHeights.size]);
   useFrame((_, delta) => {
      const { elapsed, playing } = useStages.getState();
      if (playing) pulseTime.current = (pulseTime.current + delta) % pulseSeconds;
      const remaining = cooling ? Math.max(0, 1 - elapsed / coolingSeconds) : 1;
      const phase = pulseTime.current / pulseSeconds;
      const pulse = reducedMotion.matches ? 1 : 1 - Math.abs(2 * phase - 1);
      heat.structure.value = pulse * remaining;
      heat.contents.value = .16 * remaining;
      heat.grid.value = MathUtils.smoothstep(pulse, .35, .65) * remaining;
      if (markMaterial.current) {
         markMaterial.current.uniforms.heatOpacity.value = .95 * remaining;
         markMaterial.current.uniforms.heatMotion.value = reducedMotion.matches ? 0 : phase * 2;
      }

      const mesh = marks.current;
      if (!mesh || !simulation) return;
      let count = 0;
      if (remaining > 0) for (const bird of simulation.birds) {
         const height = markHeights.get(bird.id);
         if (height === undefined) continue;
         mesh.setMatrixAt(count++, matrix.makeTranslation(bird.x, height + bird.height, bird.z));
      }
      mesh.count = count;
      if (count > 0) mesh.instanceMatrix.needsUpdate = true;
   });
   return markHeights.size > 0 && <instancedMesh ref={marks} args={[undefined, undefined, markHeights.size]} name="corral-heat" frustumCulled={false} raycast={() => null}>
      <planeGeometry args={[.34, .29]} />
      <shaderMaterial ref={markMaterial} uniforms={uniforms} vertexShader={heatVertex} fragmentShader={heatFragment}
         transparent depthWrite={false} toneMapped={false} />
   </instancedMesh>;
}

interface Framing { eye: Vector3; target: Vector3; zoom: number }

/** The response inherits the settled camera, including subsequent manual adjustments. */
export function AirQualityCamera({ mode, corral, house, onReveal, automatic = true }: {
   mode?: Stage["airQualityShot"]; corral?: CorralLayout; house?: SceneObject; onReveal: (open: boolean) => void; automatic?: boolean;
}) {
   const { camera, controls, size, scene } = useThree();
   const preparing = useScenePreparing(), loading = useLoadingSession();
   const heat = useContext(CorralHeatContext);
   const houseInside = useHouseInterior(s => house ? (s.rooms[house.id] ?? DEFAULT_HOUSE_ROOM).inside : false);
   useEffect(() => {
      if (mode && house && houseInside) useHouseInterior.getState().update(house.id, { inside: false });
   }, [mode, house, houseInside]);
   const shot = useRef<{ cycle: number; original: Framing; from: Framing; to: Framing; arrived: boolean } | null>(null);
   useEffect(() => {
      if (!import.meta.env.DEV || !mode) return;
      const bridge = { snapshot: () => {
         const roof = scene.getObjectByName("corral-gambrel-roof");
         const marks = scene.getObjectByName("corral-heat") as InstancedMesh<PlaneGeometry, ShaderMaterial> | undefined;
         return { mode, houseInside, arrived: shot.current?.arrived ?? false, eye: camera.position.toArray(),
            heatVisible: !!marks?.count, heatBirdCount: marks?.count ?? 0,
            heatStructure: heat?.structure.value ?? 0, heatContents: heat?.contents.value ?? 0,
            heatGrid: heat?.grid.value ?? 0, heatMotion: marks?.material.uniforms.heatMotion.value ?? 0,
            target: (controls as OrbitControls | null)?.target.toArray(), zoom: camera.zoom,
            roofVisible: roof?.visible, roofOpacity: (roof as import("three").Mesh | undefined)?.material instanceof Array ? undefined : ((roof as import("three").Mesh | undefined)?.material as MeshStandardMaterial | undefined)?.opacity };
      } };
      Object.assign(window, { __airQualityPresentation: bridge });
      return () => { if (window["__airQualityPresentation"] === bridge) delete window["__airQualityPresentation"]; };
   }, [mode, houseInside, scene, camera, controls, heat]);
   useFrame(() => {
      if (!(camera instanceof OrthographicCamera) || !controls) return;
      if (!automatic) {
         shot.current = null;
         onReveal(!!mode && (mode === "corral" || useStages.getState().elapsed >= 6.5));
         return;
      }
      const orbit = controls as OrbitControls;
      const apply = (framing: Framing) => {
         camera.position.copy(framing.eye); orbit.target.copy(framing.target); camera.zoom = framing.zoom;
         camera.updateProjectionMatrix(); orbit.update();
      };
      if (!mode) {
         if (shot.current) { apply(shot.current.original); shot.current = null; onReveal(false); }
         return;
      }
      if (!corral || preparing || loading?.ready === false) return;
      const state = useStages.getState();
      if (shot.current?.cycle !== state.cycle) {
         const previous = shot.current;
         const original = previous?.original ?? { eye: camera.position.clone(), target: orbit.target.clone(), zoom: camera.zoom };
         const target = new Vector3(corral.x, (corral.floorY ?? 0) + 1, corral.z);
         const offset = orbit.position0.clone().sub(orbit.target0);
         const to = { target, eye: target.clone().add(offset), zoom: INITIAL_ZOOM * 1.03 * Math.min(1, size.width / 1000) };
         const garden = new Vector3(.75, 1, .75);
         const from = { target: garden, eye: garden.clone().add(offset), zoom: to.zoom };
         const inherited = mode === "corral" && previous?.arrived;
         shot.current = { cycle: state.cycle, original, from, to, arrived: !!inherited };
         onReveal(mode === "corral");
         if (mode === "corral") { if (!inherited) apply(to); shot.current.arrived = true; return; }
         apply(from);
      }
      const current = shot.current;
      if (!current || current.arrived) return;
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const amount = reducedMotion ? 1 : MathUtils.smoothstep(state.elapsed, 5, 6.5);
      camera.position.lerpVectors(current.from.eye, current.to.eye, amount);
      orbit.target.lerpVectors(current.from.target, current.to.target, amount);
      camera.zoom = MathUtils.lerp(current.from.zoom, current.to.zoom, amount);
      camera.updateProjectionMatrix(); orbit.update();
      if (amount === 1) { current.arrived = true; onReveal(true); }
   });
   return null;
}

