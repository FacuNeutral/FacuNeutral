import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useGLTF, useProgress } from "@react-three/drei";
import { Camera, CanvasTexture, Color, Group, Mesh, OrthographicCamera, SRGBColorSpace, Vector3 } from "three";
import { henModelUrl } from "../assets/manifest";
import { createHenRig } from "../objects/entities/chicken/henRig";
import { applyHenAnimation } from "../objects/entities/chicken/useHenAnimation";
import { FlowersInstances } from "../objects/environmental/flowers/Flowers";
import { LoadingHologramEffects } from "./LoadingHologram";
import ModularTerrain from "../scene/terrain/ModularTerrain";
import { createModularTile } from "../scene/terrain/modularTilePresets";
import { RockInstances } from "../objects/environmental/rock/Rock";
import type { TerrainCell } from "../data/scenarioSchema";

const grass = () => "grass" as const;
// Sixteen dry quadrants remain inside a ring of the existing river tiles.
const riverCell = { ...createModularTile("water"), waterPopulation: "empty" as const };
const arrivalCell = (x: number, z: number): TerrainCell => {
   if (x < -2 || x > 1 || z < -2 || z > 1) return riverCell;
   if (x === -2 || x === 1) return { ...createModularTile(z % 2 ? "meadow" : "blue-flowers"), growth: 1 };
   if (z === -2) return createModularTile("tall-grass", 0, 0);
   return { height: 0 };
};
const flowers = [
   [-1.6, -1.4, 0.2], [-1.3, 0.4, 0.17], [1.5, -1.1, 0.23], [1.35, 1.15, 0.18], [-0.7, -1.55, 0.16],
].map(([x, z, scale], i) => ({ id: `arrival-flowers-${i}`, position: [x, 0, z] as [number, number, number], scale }));
const shoreRocks = Array.from({ length: 28 }, (_, i) => {
   const side = Math.floor(i / 7), along = -1.9 + (i % 7) * 0.63;
   const jitter = Math.sin(i * 12.3) * 0.13;
   const x = side < 2 ? (side === 0 ? -2 : 2) + jitter : along;
   const z = side < 2 ? along : (side === 2 ? -2 : 2) + jitter;
   return { id: `arrival-rock-${i}`, position: [x, -0.16, z] as [number, number, number],
      rotationY: i * 2.399, scale: 0.25 + (Math.sin(i * 7.1) + 1) * 0.1 };
}).filter(rock => !(rock.position[2] > 1.7 && Math.abs(rock.position[0]) < 1.15));
const smooth = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };

/** A shared clock drives the pose, ground travel and physical button contact. */
export function LoadingArrival({ seconds = 4, color = "#e6ad55", exiting = false, button, projectionCamera, onReady, onExit, loading = false, progress = 100, hologramColor = "#bdeaff", frameCamera = false, onPrepared }: {
   onPrepared?: () => void; loading?: boolean; progress?: number; hologramColor?: string; frameCamera?: boolean;
   seconds?: number; color?: string; exiting?: boolean; button?: RefObject<HTMLButtonElement>;
   projectionCamera?: Camera; onReady?: () => void; onExit?: () => void;
}) {
   const { scene } = useGLTF(henModelUrl);
   const rig = useMemo(() => { const rig = createHenRig(scene); applyHenAnimation(rig, "sleep", 0, 1); return rig; }, [scene]);
   const contact = useMemo(() => {
      // Locate the beak in the normalized GLB, then solve the existing peck cycle
      // against the cap's depressed top instead of guessing a travel distance.
      let vertex = 0, mesh = rig.meshes[0], furthest = -Infinity;
      const tip = new Vector3();
      for (const candidate of rig.meshes) {
         const positions = candidate.geometry.getAttribute("position");
         for (let i = 0; i < positions.count; i++) {
            if (positions.getY(i) > 0.65 && positions.getZ(i) > furthest) {
               vertex = i; mesh = candidate; furthest = positions.getZ(i);
            }
         }
      }
      const sample = (t: number) => {
         applyHenAnimation(rig, "peck", t, 0);
         rig.model.updateMatrixWorld(true); mesh.skeleton.update();
         mesh.getVertexPosition(vertex, tip);
      };
      let low = 0, high = Math.PI / 10;
      for (let i = 0; i < 20; i++) {
         const mid = (low + high) / 2; sample(mid);
         if (tip.y > 0.165) low = mid; else high = mid;
      }
      sample(high);
      const result = { time: high, z: 1.7 - tip.z };
      applyHenAnimation(rig, "sleep", 0, 1);
      return result;
   }, [rig]);
   const platform = useRef<Group>(null), bird = useRef<Group>(null), cap = useRef<Mesh>(null);
   const time = useRef(0), exitTime = useRef(0), ready = useRef(false), dismissed = useRef(false);
   const { camera, size, gl, scene: renderScene } = useThree();
   const assetsLoading = useProgress(state => state.active);
   useEffect(() => {
      if (assetsLoading || !platform.current) return;
      let cancelled = false;
      // compileAsync traverses hidden meshes too: prepare the complete island
      // while only the rotating hologram is visible. No image is rendered or copied.
      void gl.compileAsync(platform.current, camera, renderScene).then(() => {
         if (!cancelled) onPrepared?.();
      });
      return () => { cancelled = true; };
   }, [gl, camera, renderScene, assetsLoading, onPrepared]);
   const yaw = useRef(0), stoppedYaw = useRef<number | null>(null);
   const cameraTarget = useMemo(() => new Vector3(), []);
   const corners = useMemo(() => [new Vector3(), new Vector3(), new Vector3(), new Vector3()], []);
   const texture = useMemo(() => {
      const canvas = document.createElement("canvas"); canvas.width = 768; canvas.height = 256;
      const context = canvas.getContext("2d")!;
      context.fillStyle = color; context.fillRect(0, 0, 768, 256);
      context.fillStyle = new Color(color).getHSL({ h: 0, s: 0, l: 0 }).l > 0.55 ? "#29251e" : "#ffffff";
      context.font = "600 100px system-ui, sans-serif"; context.textAlign = "center"; context.textBaseline = "middle";
      context.fillText("Comenzar", 384, 128);
      const texture = new CanvasTexture(canvas); texture.colorSpace = SRGBColorSpace; return texture;
   }, [color]);
   useEffect(() => () => rig.dispose(), [rig]);
   useEffect(() => () => texture.dispose(), [texture]);
   useFrame((_, delta) => {
      if (loading) {
         yaw.current += delta * Math.PI / 6;
         stoppedYaw.current = null;
         time.current = 0;
      } else {
         stoppedYaw.current ??= Math.atan2(Math.sin(yaw.current), Math.cos(yaw.current));
         time.current = Math.min(seconds, time.current + delta);
      }
      const p = time.current / seconds;
      const orient = smooth(p / 0.18);
      // Rotation, materialization and walking all operate on this one persistent rig.
      if (loading) applyHenAnimation(rig, "sleep", 0, 1);
      else if (p < 0.32) applyHenAnimation(rig, "sleep", 0, 1 - smooth((p - 0.18) / 0.14));
      else if (p < 0.8) applyHenAnimation(rig, "walk", (p - 0.32) * seconds, 0);
      else {
         applyHenAnimation(rig, "peck", smooth((p - 0.8) / 0.2) * contact.time, 0);
      }
      if (bird.current) {
         bird.current.position.z = smooth((p - 0.32) / 0.48) * contact.z;
         bird.current.rotation.y = loading ? yaw.current : (stoppedYaw.current ?? 0) * (1 - orient);
      }
      if (frameCamera && camera instanceof OrthographicCamera) {
         camera.position.set(1.8, 3.8, 7);
         cameraTarget.set(0, 0.2, 0); camera.lookAt(cameraTarget);
         camera.zoom = Math.min(size.width / 8.1, size.height / 6.0);
         camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      }
      if (p >= 1 && !ready.current) { ready.current = true; onReady?.(); }
      if (cap.current) cap.current.position.y = 0.13 - smooth((p - 0.97) / 0.03) * 0.045;
      if (exiting) {
         exitTime.current += delta;
         const lift = smooth(exitTime.current / 0.9);
         platform.current!.position.y = lift * 7;
         platform.current!.scale.setScalar(1 - lift * 0.18);
         if (exitTime.current >= 0.9 && !dismissed.current) { dismissed.current = true; onExit?.(); }
      }
      // The keyboard/pointer target follows the actual projected 3D cap, including lift.
      if (button?.current && cap.current) {
         platform.current!.updateMatrixWorld(true);
         const coordinates = [[-0.85, 0.08, -0.28], [0.85, 0.08, -0.28], [-0.85, 0.08, 0.28], [0.85, 0.08, 0.28]];
         coordinates.forEach((v, i) => corners[i].set(v[0], v[1], v[2]).applyMatrix4(cap.current!.matrixWorld).project(projectionCamera ?? camera));
         const xs = corners.map(v => (v.x + 1) * 50), ys = corners.map(v => (1 - v.y) * 50);
         Object.assign(button.current.style, { left: `${Math.min(...xs)}%`, top: `${Math.min(...ys)}%`,
            width: `${Math.max(...xs) - Math.min(...xs)}%`, height: `${Math.max(...ys) - Math.min(...ys)}%` });
      }
   }, -1);
   return <group ref={platform} name="loading-arrival">
      <group visible={!loading}><group scale={2 / 3} position={[0.5, 0, 0.5]}><ModularTerrain tiles={6} tileType={grass} cellAt={arrivalCell} stones={0.25} /></group>
      <FlowersInstances placements={flowers} />
      <RockInstances variant="moss" placements={shoreRocks.filter((_, i) => i % 3 === 0)} />
      <RockInstances variant="plain" placements={shoreRocks.filter((_, i) => i % 3 !== 0)} />
      <mesh position={[0, 0.02, 1.7]}><boxGeometry args={[1.85, 0.15, 0.72]} /><meshStandardMaterial color="#3d3025" roughness={0.7} /></mesh>
      <mesh ref={cap} position={[0, 0.13, 1.7]} name="start-button">
         <boxGeometry args={[1.7, 0.16, 0.56]} />
         {[0, 1, 2, 3, 4, 5].map(face => <meshStandardMaterial key={face} attach={`material-${face}`} color={face === 2 ? "white" : color} map={face === 2 ? texture : null} roughness={0.55} />)}
      </mesh></group>
      <group ref={bird}>
         <primitive object={rig.model} dispose={null} />
         <LoadingHologramEffects rig={rig} progress={progress} color={hologramColor} active={loading} />
      </group>
   </group>;
}
