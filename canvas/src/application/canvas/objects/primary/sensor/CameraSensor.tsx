import { useContext, useEffect, useMemo, useRef } from "react";
import { InfraredVisionContext } from "../../../environment/effects/infraredVision";
import { useFrame } from "@react-three/fiber";
import { CylinderGeometry, Float32BufferAttribute, Group, MeshBasicMaterial, Quaternion, Vector3, type BufferGeometry } from "three";
import EnvironmentInstances from "../../../shared/EnvironmentInstances";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { animateSensorLed, createSensorLedMaterial, SENSOR_LED_GEOMETRY } from "./sensorModel";
import { CAMERA_HEAD, CAMERA_LENS, CAMERA_MOUNT } from "./cameraModel";
import type { SensorPlacement } from "./Sensor.types";

const RAYS = 6;
const SCAN_LENGTH = 1.25;
const LASER_BLINK_HZ = 9;

/** Build the short open cone once per settings change, in a single draw call. */
function createLaserCone(angle: number, thickness: number) {
   const radius = Math.tan(angle * Math.PI / 360) * SCAN_LENGTH;
   const up = new Vector3(0, 1, 0);
   const parts: BufferGeometry[] = Array.from({ length: RAYS }, (_, index) => {
      const phase = index / RAYS * Math.PI * 2;
      const end = new Vector3(Math.cos(phase) * radius, Math.sin(phase) * radius, SCAN_LENGTH);
      const beam = new CylinderGeometry(thickness / 2, thickness / 2, end.length(), 5);
      beam.applyQuaternion(new Quaternion().setFromUnitVectors(up, end.clone().normalize()));
      beam.translate(end.x / 2, end.y / 2, end.z / 2);
      const count = beam.getAttribute("position").count;
      const direction = end.clone().normalize();
      const axes = new Float32Array(count * 3);
      for (let vertex = 0; vertex < count; vertex++) direction.toArray(axes, vertex * 3);
      beam.setAttribute("laserAxis", new Float32BufferAttribute(axes, 3));
      beam.setAttribute("laserPhase", new Float32BufferAttribute(new Float32Array(count).fill(phase), 1));
      return beam;
   });
   const geometry = mergeGeometries(parts)!;
   parts.forEach(part => part.dispose());
   geometry.computeBoundingSphere();
   geometry.computeBoundingBox();
   return geometry;
}

function CameraDevice({ placement }: { placement: SensorPlacement }) {
   const infrared = useContext(InfraredVisionContext);
   const scanning = infrared ?? placement.cameraScan !== false;
   const head = useRef<Group>(null), cone = useRef<Group>(null);
   const time = useRef(0);
   const scanTime = useRef({ value: 0 });
   const led = useMemo(() => createSensorLedMaterial(), []);
   const laser = useMemo(() => {
      const material = new MeshBasicMaterial({ color: placement.cameraScanColor ?? "#ff352b", transparent: true, opacity: .78, toneMapped: false, depthWrite: false });
      material.userData.labPreview = true;
      // Animate each ray's centerline in the vertex shader, preserving its thickness.
      material.onBeforeCompile = shader => {
         shader.uniforms.laserTime = scanTime.current;
         shader.vertexShader = `attribute vec3 laserAxis;\nattribute float laserPhase;\nuniform float laserTime;\n${shader.vertexShader}`
            .replace("#include <begin_vertex>", `#include <begin_vertex>
               float growth = 0.4 + 0.6 * (0.5 + 0.5 * sin(laserTime * 2.2 - laserPhase));
               transformed += laserAxis * dot(position, laserAxis) * (growth - 1.0);`);
      };
      material.customProgramCacheKey = () => "camera-laser-growth-v1";
      return material;
   }, [placement.cameraScanColor, scanTime]);
   const angle = placement.cameraScanAngle ?? 42;
   const thickness = (placement.cameraScanThickness ?? .008) / (placement.scale ?? 1);
   const geometry = useMemo(() => createLaserCone(angle, thickness), [angle, thickness]);
   useEffect(() => () => geometry.dispose(), [geometry]);
   useEffect(() => () => led.dispose(), [led]);
   useEffect(() => () => laser.dispose(), [laser]);
   useFrame((state, dt) => {
      time.current += Math.min(dt, .05);
      if (!head.current) return;
      const t = time.current;
      const moving = placement.cameraMotion !== false;
      head.current.rotation.set(.43 + (moving ? Math.sin(t * .43) * .08 : 0), moving ? Math.sin(t * .48) * .48 : 0, 0);
      animateSensorLed(led, t, placement.sensorLedMode);
      scanTime.current.value = t;
      if (cone.current) {
         // Rapid flashes share the existing animation clock without rebuilding geometry.
         cone.current.visible = (t * LASER_BLINK_HZ) % 1 < .6;
         cone.current.rotation.z = t * .4;
      }
      if (moving || scanning || placement.sensorLedMode !== "off") state.invalidate();
   });
   return <group name="camera-sensor" userData={{ sceneObjectId: placement.id }} position={placement.position}
      rotation={[0, (placement.rotationY ?? 0) + Math.PI / 2, 0]} scale={placement.scale ?? 1} dispose={null}>
      <group ref={head} name="camera-pan-tilt" position={[0, .23, .19]}>
         <mesh geometry={CAMERA_HEAD.geometry} material={CAMERA_HEAD.material} castShadow receiveShadow />
         <mesh geometry={SENSOR_LED_GEOMETRY} material={led} position={[0, .18, .31]} scale={[.026, .025, .026]} />
         {scanning && <group ref={cone} position={CAMERA_LENS}>
            <mesh name="camera-scan-rays" geometry={geometry} material={laser} frustumCulled={false} raycast={() => null} />
         </group>}
      </group>
   </group>;
}

export default function CameraSensors({ placements }: { placements: SensorPlacement[] }) {
   return <>
      <group>
         <EnvironmentInstances model={CAMERA_MOUNT} placements={placements.map(placement => ({ ...placement, rotationY: (placement.rotationY ?? 0) + Math.PI / 2 }))} />
      </group>
      {placements.map(placement => <CameraDevice key={placement.id} placement={placement} />)}
   </>;
}
