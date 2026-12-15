import { Html } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { Camera, Droplet, Radio, Router, Server, Thermometer, Wheat, Wind, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { CurvePath, LineCurve3, MathUtils, OrthographicCamera, QuadraticBezierCurve3, Vector3, type Group } from "three";
import type { OrbitControls } from "three-stdlib";
import { blynkLogoUrl } from "../assets/manifest";
import type { SceneObject } from "../data/scenarioSchema";
import { WINDOW_MOTOR_CABLE } from "../objects/primary/enclosure/enclosureModel";
import AccessPoint from "../objects/primary/sensor/AccessPoint";
import { SUPPLY_TANK_X } from "../objects/primary/supply-system/SupplySystem.types";
import { createDashboardTexture } from "../shared/dashboardTexture";
import type { CorralLayout, CorralWiringLayout } from "./assemblies/corralLayout";
import { objectSlot } from "./config/editorPlacement";
import { sandboxDimensions, sandboxScale } from "./config/sandboxSizing";
import "./system-connectivity.css";

export type ConnectivityView = "farm" | "desk";
type Point = SceneObject["position"];
const UP = new Vector3(0, 1, 0);
const ROUTER: Point = [.70, 1.18, -1.34];
const API: Point = [.54, 2.28, -1.32];
const MONITOR: Point = [-.45, 1.52, -1.412];
const SERVER: Point = [MONITOR[0], API[1], MONITOR[2]];
const MONITOR_INPUT: Point = [MONITOR[0], 1.81, MONITOR[2]];
const PHONE: Point = [-1.48, 1.10, -1.206];
const LOCAL = "#21e6d1";
const UPLINK = "#f5d074";
const SIGNAL_PHASES = [0, .5];
const viewportOrigin = () => [0, 0];
const FAN_CABLE = [.56, 1.91, .13] as const;

function cablePath(points: Vector3[]) {
   const path = new CurvePath<Vector3>();
   let cursor = points[0];
   for (let index = 1; index < points.length - 1; index++) {
      const corner = points[index];
      const next = points[index + 1];
      const radius = Math.min(.09, corner.distanceTo(cursor) / 2, corner.distanceTo(next) / 2);
      const entry = corner.clone().lerp(cursor, radius / corner.distanceTo(cursor));
      const exit = corner.clone().lerp(next, radius / corner.distanceTo(next));
      path.add(new LineCurve3(cursor, entry));
      path.add(new QuadraticBezierCurve3(entry, corner, exit));
      cursor = exit;
   }
   path.add(new LineCurve3(cursor, points[points.length - 1]));
   return path;
}

export function CorralWiring({ layout, corral, objects }: { layout: CorralWiringLayout; corral: CorralLayout; objects: SceneObject[] }) {
   const { accessPoint, rotation, windows, fan } = layout;
   const { cables, fanSocket } = useMemo(() => {
      const origin = new Vector3(...accessPoint);
      const sections = new Map(corral.sections);
      const sides = new Map(corral.windowSides);
      const sockets = objects.flatMap(object => {
         const isFan = object.id === fan?.id;
         if (!isFan && !windows.has(object.id)) return [];
         const section = sections.get(object.id)?.[0];
         const position = new Vector3(...object.position);
         if (section) position.setComponent(section.axis, section.coordinate);
         const slot = objectSlot(object);
         position.y += sandboxDimensions(slot).groundOffset * object.size;
         const [x, y, z] = isFan ? FAN_CABLE : WINDOW_MOTOR_CABLE;
         const angle = MathUtils.degToRad(object.rotation);
         const side = sides.get(object.id) ?? (Math.cos(angle - rotation) < 0 ? 1 : -1);
         const point = new Vector3(x, y, -side * z).multiplyScalar(sandboxScale(slot))
            .applyAxisAngle(UP, angle).add(position).sub(origin).applyAxisAngle(UP, -rotation);
         return [{ id: object.id, point, isFan }];
      }).sort((a, b) => Math.abs(a.point.x) - Math.abs(b.point.x));
      return {
         fanSocket: sockets.find(socket => socket.isFan)?.point.toArray(),
         cables: sockets.map(({ id, point }, index) => {
            const port = (index - 1) * .12;
            const height = corral.eave - origin.y - .28 + index * .075;
            const depth = -.095;
            const points = [
               point, new Vector3(point.x, height, depth), new Vector3(port, height, depth),
               new Vector3(port, .37, depth), new Vector3(port, .28, .045),
            ].filter((vertex, i, vertices) => i === 0 || vertex.distanceToSquared(vertices[i - 1]) > .000001);
            return { id, path: cablePath(points) };
         }),
      };
   }, [accessPoint, rotation, windows, fan, corral, objects]);
   return <group name="corral-wired-controls" position={accessPoint} rotation={[0, rotation, 0]}>
      <AccessPoint />
      {fanSocket && <mesh position={fanSocket} castShadow>
         <boxGeometry args={[.11, .12, .11]} />
         <meshStandardMaterial color="#242729" roughness={.75} />
      </mesh>}
      {cables.map(({ id, path }) => <mesh key={id} name="black-device-cable">
         <tubeGeometry args={[path, 64, .024, 6, false]} />
         <meshStandardMaterial color="#101112" roughness={.78} />
      </mesh>)}
   </group>;
}

export function deskPoint(house: SceneObject, point: Point) {
   const slot = objectSlot(house);
   return new Vector3(...point).multiplyScalar(sandboxScale(slot))
      .applyAxisAngle(UP, MathUtils.degToRad(house.rotation))
      .add(new Vector3(...house.position).addScaledVector(UP, sandboxDimensions(slot).groundOffset * house.size));
}

interface Framing { eye: Vector3; target: Vector3; zoom: number }
interface FramingTransition { from: Framing; to: Framing; startedAt?: number }
const FOCUS_TRANSITION_MS = 950;

export function ConnectivityCamera({ view, corral, house }: { view?: ConnectivityView; corral?: CorralLayout; house?: SceneObject }) {
   const { camera, controls, size } = useThree();
   const orbit = controls as OrbitControls | null;
   const original = useRef<Framing | null>(null);
   const transition = useRef<FramingTransition | null>(null);
   const previousView = useRef<ConnectivityView | undefined>(undefined);
   const reducedMotion = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
   useEffect(() => {
      if (!(camera instanceof OrthographicCamera) || !orbit) return;
      const enteringFarm = view === "farm" && !previousView.current;
      previousView.current = view;
      transition.current = null;
      const from = { eye: camera.position.clone(), target: orbit.target.clone(), zoom: camera.zoom };
      if (!view) {
         if (original.current) {
            camera.position.copy(original.current.eye);
            orbit.target.copy(original.current.target);
            camera.zoom = original.current.zoom;
            camera.updateProjectionMatrix();
            orbit.update();
         }
         original.current = null;
         return;
      }
      original.current ??= from;
      let to: Framing;
      if (view === "desk" && house) {
         const scale = sandboxScale(objectSlot(house));
         const target = deskPoint(house, [-.22, 1.9, -.65]);
         // An orthographic camera can sit outside the farm at the same visual scale.
         // Keep foreground structures inside the view volume throughout the orbit.
         const offset = new Vector3(-.66, .84, .75).normalize()
            .applyAxisAngle(UP, MathUtils.degToRad(house.rotation))
            .multiplyScalar(original.current.eye.distanceTo(original.current.target));
         to = {
            eye: target.clone().add(offset),
            target,
            zoom: Math.min(size.width / 6.7, size.height / 5.4) / scale,
         };
      } else if (view === "farm" && corral) {
         const target = new Vector3(corral.x + corral.width * .55, 1.7, corral.z - corral.depth * .13);
         const offset = orbit.position0.clone().sub(orbit.target0);
         const screenRight = new Vector3().crossVectors(UP, offset).normalize();
         const wideFraming = MathUtils.clamp(size.width / size.height - 1, 0, 1);
         target.addScaledVector(screenRight, -3.4 * wideFraming);
         to = {
            target, eye: target.clone().add(offset),
            zoom: .93 * Math.min(size.width / (corral.depth + 8), size.height / (corral.width + 7.5)),
         };
      } else return;
      transition.current = enteringFarm
         ? { from: { eye: orbit.position0.clone(), target: orbit.target0.clone(), zoom: orbit.zoom0 }, to }
         : { from, to, startedAt: performance.now() };
   }, [view, corral, house, camera, orbit, size.width, size.height]);
   useFrame(() => {
      const movement = transition.current;
      if (!movement || !(camera instanceof OrthographicCamera) || !orbit) return;
      const { from, to } = movement;
      const now = performance.now();
      movement.startedAt ??= now;
      const amount = reducedMotion ? 1 : MathUtils.smoothstep(now - movement.startedAt, 0, FOCUS_TRANSITION_MS);
      camera.position.lerpVectors(from.eye, to.eye, amount);
      orbit.target.lerpVectors(from.target, to.target, amount);
      camera.zoom = MathUtils.lerp(from.zoom, to.zoom, amount);
      camera.updateProjectionMatrix();
      orbit.update();
      if (amount === 1) transition.current = null;
   });
   return null;
}

function NetworkLabel({ position, icon: Icon, children, large = false }: { position: Point; icon?: LucideIcon; children: ReactNode; large?: boolean }) {
   const canvas = useThree(state => state.gl.domElement);
   const portal = useMemo(() => ({ current: canvas.parentElement! }), [canvas]);
   return <Html center position={position} portal={portal} zIndexRange={[9, 1]} style={{ pointerEvents: "none" }}>
      <span className={large ? "system-network-label system-network-label--large" : "system-network-label"}>
         {Icon && <Icon size={large ? 17 : 14} aria-hidden="true" />}{children}
      </span>
   </Html>;
}

function Signal({ points, color = LOCAL, delay = 0 }: { points: Point[]; color?: string; delay?: number }) {
   const { gl, size } = useThree();
   const portal = useMemo(() => ({ current: gl.domElement.parentElement! }), [gl]);
   const anchor = useRef<Group>(null);
   const line = useRef<SVGPolylineElement>(null);
   const packets = useRef<(SVGCircleElement | null)[]>([]);
   const path = useMemo(() => {
      const vertices = points.map(point => new Vector3(...point));
      let distance = 0;
      const legs = [];
      for (let index = 1; index < vertices.length; index++) {
         const from = vertices[index - 1], to = vertices[index];
         const length = from.distanceTo(to);
         legs.push({ from, to, length, start: distance });
         distance += length;
      }
      return { vertices, legs, distance, projected: new Vector3() };
   }, [points]);
   const reducedMotion = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
   useFrame(({ camera, clock, size }) => {
      const group = anchor.current;
      if (!group || !line.current) return;
      group.updateWorldMatrix(true, false);
      camera.updateMatrixWorld();
      const project = () => {
         path.projected.applyMatrix4(group.matrixWorld).project(camera);
         return `${(path.projected.x + 1) * size.width / 2},${(1 - path.projected.y) * size.height / 2}`;
      };
      line.current.setAttribute("points", path.vertices.map(vertex => {
         path.projected.copy(vertex);
         return project();
      }).join(" "));
      SIGNAL_PHASES.forEach((phase, index) => {
         const packet = packets.current[index];
         if (!packet) return;
         const distance = ((clock.elapsedTime / 2.2 + delay + phase) % 1) * path.distance;
         const leg = path.legs.find(({ start, length }) => distance < start + length);
         if (!leg) return;
         path.projected.lerpVectors(leg.from, leg.to, (distance - leg.start) / leg.length);
         packet.setAttribute("transform", `translate(${project()})`);
      });
   });
   return <group ref={anchor}>
      <Html portal={portal} calculatePosition={viewportOrigin} zIndexRange={[0, 0]} style={{ pointerEvents: "none" }}>
         <svg width={size.width} height={size.height} style={{ display: "block" }} aria-hidden="true">
            <polyline ref={line} fill="none" stroke={color} strokeWidth={2.25} strokeOpacity={.9}
               strokeDasharray="4 6" strokeLinecap="round" strokeLinejoin="round" />
            {!reducedMotion && SIGNAL_PHASES.map((phase, index) => (
               <circle key={phase} ref={element => { packets.current[index] = element; }}
                  r={7.6} fill={color} fillOpacity={.8} transform="translate(-20,-20)" />
            ))}
         </svg>
      </Html>
   </group>;
}


function AppScreen({ position, width, height, tilt = 0 }: { position: Point; width: number; height: number; tilt?: number }) {
   const compact = width < height;
   const texture = useMemo(() => createDashboardTexture(compact), [compact]);
   useEffect(() => () => texture.dispose(), [texture]);
   return <mesh position={position} rotation={[tilt, 0, 0]}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
   </mesh>;
}

function DeskNetwork({ house }: { house: SceneObject }) {
   const slot = objectSlot(house);
   return <group position={deskPoint(house, [0, 0, 0])} rotation={[0, MathUtils.degToRad(house.rotation), 0]} scale={sandboxScale(slot)}>
      <Signal points={[ROUTER, [.89, 1.18, -1.32], [.89, 2.28, -1.32], API]} color={UPLINK} />
      <Signal points={[API, SERVER]} delay={.25} />
      <Signal points={[SERVER, MONITOR_INPUT]} delay={.5} />
      <Signal points={[SERVER, [-1.48, 2.28, -1.32], [-1.48, 1.25, -1.19]]} delay={.5} />
      <NetworkLabel position={[1.18, 1.33, -.88]} icon={Router} large>Conexión a internet</NetworkLabel>
      <NetworkLabel position={API}><img className="system-network-logo" src={blynkLogoUrl} alt="Blynk API" width={76} height={32} /></NetworkLabel>
      <NetworkLabel position={SERVER} icon={Server} large>Servidor</NetworkLabel>
      <AppScreen position={MONITOR} width={.84} height={.53} />
      <AppScreen position={PHONE} width={.125} height={.237} tilt={-.25} />
   </group>;
}

export default function SystemConnectivity({ view, objects, accessPoint, house }: { view: ConnectivityView; objects: SceneObject[]; accessPoint?: Point; house?: SceneObject }) {
   if (view === "desk") return house ? <DeskNetwork house={house} /> : null;
   if (!accessPoint) return null;
   const relay: Point = [accessPoint[0], accessPoint[1] + .28, accessPoint[2]];
   const router = house && deskPoint(house, ROUTER).toArray();
   return <>
      <NetworkLabel position={[relay[0], relay[1] + .45, relay[2]]} icon={Radio}>Punto de acceso</NetworkLabel>
      {router && <>
         <Signal points={[relay, router]} color={UPLINK} delay={.4} />
         <NetworkLabel position={[router[0] + .9, router[1] - .25, router[2]]} icon={Router}>Conexión a internet</NetworkLabel>
      </>}
      {objects.map((object, index) => {
         const [x, y, z] = object.position;
         const top = y + sandboxDimensions(objectSlot(object)).height * object.size;
         let device: Point = [x, top - .15, z];
         let icon: LucideIcon;
         let label: string;
         switch (object.object) {
            case "sensor-01": icon = Wind; label = "Calidad del aire"; break;
            case "sensor-02": icon = Thermometer; label = "Clima exterior"; break;
            case "sensor-camera": icon = Camera; label = "Cámara rastreadora"; break;
            case "supply-system": {
               const angle = MathUtils.degToRad(object.rotation);
               const offset = SUPPLY_TANK_X * object.size;
               device = [x + Math.cos(angle) * offset, top - .22, z - Math.sin(angle) * offset];
               const water = object.variant === "water";
               icon = water ? Droplet : Wheat;
               label = water ? "Nivel de agua" : "Nivel de alimento";
               break;
            }
            default: return null;
         }
         const labelPosition: Point = object.variant === "corn"
            ? [device[0] + .85, top - .15, device[2]]
            : [device[0], top + .25, device[2]];
         return <group key={object.id}>
            <Signal points={[device, relay]} delay={index * .173} />
            <NetworkLabel position={labelPosition} icon={icon}>{label}</NetworkLabel>
         </group>;
      })}
   </>;
}
