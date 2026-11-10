/* eslint-disable react-hooks/immutability -- R3F owns mutable camera and light instances. */
import { useEffect, useRef } from "react";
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

