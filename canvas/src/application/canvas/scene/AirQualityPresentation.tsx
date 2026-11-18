/* eslint-disable react-hooks/immutability -- R3F owns mutable camera and light instances. */
import { useEffect, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { MathUtils, OrthographicCamera, Vector3, type MeshStandardMaterial } from "three";
import type { OrbitControls } from "three-stdlib";
import type { SceneObject } from "../data/scenarioSchema";
import type { Stage } from "../data/stageSchema";
import { useStages } from "../state/stagesStore";
import { useLoadingSession, useScenePreparing } from "../core/loadingContext";
import { INITIAL_ZOOM } from "../core/CanvasViewport";
import type { CorralLayout } from "./assemblies/corralLayout";
import { DEFAULT_HOUSE_ROOM, useHouseInterior } from "../state/houseInterior";
import { useQuickRenderSettings } from "../state/quickRenderSettings";

const heatVertex = /* glsl */ `
   varying vec2 heatUv;

   void main() {
      heatUv = uv;
      vec4 center = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      gl_Position = projectionMatrix * (center + vec4(position.xy, 0.0, 0.0));
   }
`;

const heatFragment = /* glsl */ `
   uniform float heatTime;
   varying vec2 heatUv;

   void main() {
      vec2 p = heatUv;
      vec2 local = (p - vec2(0.5, 0.39)) * vec2(2.05, 2.55);
      float envelope = 1.0 - smoothstep(0.08, 1.0, dot(local, local));
      float drift = p.y * 13.0 - heatTime * 1.45;
      float wisps = sin(p.x * 34.0 + sin(drift) * 1.7);
      float haze = envelope * (0.075 + 0.19 * smoothstep(0.25, 0.98, wisps));

      // Select the nearest of three strokes. Their spacing keeps their edges separate.
      float lane = clamp(floor((p.x - 0.5) / 0.085 + 0.5), -1.0, 1.0);
      float height = p.y - 0.61 + abs(lane) * 0.045;
      float wave = 1.0 - 4.0 * abs(fract(height * 8.5 - heatTime * 0.28) - 0.5);
      float offset = p.x - 0.5 - lane * 0.085 - wave * 0.017;
      // Use the within-stroke slope so lane boundaries cannot widen the antialiasing.
      float edge = max(fwidth(p.x) + 0.58 * fwidth(p.y), 0.001);
      float stroke = 1.0 - smoothstep(0.005, 0.005 + edge, abs(offset));
      stroke *= smoothstep(0.0, 0.036, height) * (1.0 - smoothstep(0.23, 0.30, height));
      float red = stroke * 0.92;

      float alpha = red + haze * (1.0 - red);
      vec3 color = mix(vec3(0.96, 0.40, 0.14), vec3(0.92, 0.04, 0.025), red / max(alpha, 0.001));
      gl_FragColor = vec4(color, alpha);
      #include <colorspace_fragment>
   }
`;

/** One depth-tested billboard for both the warm air and the three heat marks. */
export function AirQualityHeat({ corral }: { corral: CorralLayout }) {
   const enabled = useQuickRenderSettings(state => state.effectsMode === "full");
   return enabled ? <CorralHeatBillboard corral={corral} /> : null;
}

function CorralHeatBillboard({ corral }: { corral: CorralLayout }) {
   const [uniforms] = useState(() => ({ heatTime: { value: 0 } }));
   const [reducedMotion] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)"));
   useFrame((_, delta) => {
      if (!reducedMotion.matches) uniforms.heatTime.value += Math.min(delta, 0.05);
   });
   const width = Math.min(corral.width, corral.depth) * 0.9;
   const floor = corral.floorY ?? 0;
   const height = Math.min(corral.eave - floor + 0.7, 3.4);
   return <mesh name="corral-heat" position={[corral.x, floor + height * 0.59, corral.z]}>
      <planeGeometry args={[width, height]} />
      <shaderMaterial uniforms={uniforms} vertexShader={heatVertex} fragmentShader={heatFragment}
         transparent depthWrite={false} toneMapped={false} />
   </mesh>;
}

interface Framing { eye: Vector3; target: Vector3; zoom: number }

/** The response inherits the settled camera, including subsequent manual adjustments. */
export function AirQualityCamera({ mode, corral, house, onReveal, automatic = true }: {
   mode?: Stage["airQualityShot"]; corral?: CorralLayout; house?: SceneObject; onReveal: (open: boolean) => void; automatic?: boolean;
}) {
   const { camera, controls, size, scene } = useThree();
   const preparing = useScenePreparing(), loading = useLoadingSession();
   const houseInside = useHouseInterior(s => house ? (s.rooms[house.id] ?? DEFAULT_HOUSE_ROOM).inside : false);
   useEffect(() => {
      if (mode && house && houseInside) useHouseInterior.getState().update(house.id, { inside: false });
   }, [mode, house, houseInside]);
   const shot = useRef<{ cycle: number; original: Framing; from: Framing; to: Framing; arrived: boolean } | null>(null);
   useEffect(() => {
      if (!import.meta.env.DEV || !mode) return;
      const bridge = { snapshot: () => {
         const roof = scene.getObjectByName("corral-gambrel-roof");
         return { mode, houseInside, arrived: shot.current?.arrived ?? false, eye: camera.position.toArray(),
            heatVisible: scene.getObjectByName("corral-heat") !== undefined,
            target: (controls as OrbitControls | null)?.target.toArray(), zoom: camera.zoom,
            roofVisible: roof?.visible, roofOpacity: (roof as import("three").Mesh | undefined)?.material instanceof Array ? undefined : ((roof as import("three").Mesh | undefined)?.material as MeshStandardMaterial | undefined)?.opacity };
      } };
      Object.assign(window, { __airQualityPresentation: bridge });
      return () => { if (window["__airQualityPresentation"] === bridge) delete window["__airQualityPresentation"]; };
   }, [mode, houseInside, scene, camera, controls]);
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

