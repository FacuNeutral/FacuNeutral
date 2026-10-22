/* eslint-disable react-hooks/immutability -- Local Three.js animation state is updated in the frame loop. */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Group, MathUtils, MeshStandardMaterial } from "three";
import EnvironmentInstances from "../../../shared/EnvironmentInstances";
import FanAtmosphere, { type FanMotion } from "../../../environment/effects/FanAtmosphere";
import { gustAt, windDirection } from "../../../environment/weather/wind";
import { SENSOR_CABINET, SENSOR_CUPS, SENSOR_LED_GEOMETRY, SENSOR_STATION, SENSOR_VANE } from "./sensorModel";
import { sensorWind, type SensorPlacement, type SensorType } from "./Sensor.types";
export type { SensorType } from "./Sensor.types";

function SensorMotion({ type, placement }: { type: SensorType; placement: SensorPlacement }) {
   const cups = useRef<Group>(null), vane = useRef<Group>(null), airflow = useRef<Group>(null);
   const time = useRef(0), velocity = useRef(0), vaneVelocity = useRef(0);
   const motion = useRef<FanMotion>({ speed: 0, strength: 0, light: 0, time: 0 });
   const led = useMemo(() => {
      const material = new MeshStandardMaterial({ color: "#b90807", emissive: "#ff1805", emissiveIntensity: 1.8, roughness: .22, metalness: .08 });
      // A warm diode core behind a darker red lens, rather than a uniformly lit button.
      material.onBeforeCompile = shader => {
         shader.vertexShader = `varying vec2 sensorLensPosition;\n${shader.vertexShader}`
            .replace("#include <begin_vertex>", "#include <begin_vertex>\nsensorLensPosition = position.xy;");
         shader.fragmentShader = `varying vec2 sensorLensPosition;\n${shader.fragmentShader}`
            .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
               float diodeCore = pow(max(0.0, 1.0 - length(sensorLensPosition)), 2.5);
               totalEmissiveRadiance = totalEmissiveRadiance * 0.3 + vec3(1.0, 0.55, 0.13) * emissive.r * diodeCore;`);
      };
      material.customProgramCacheKey = () => "sensor-diode-lens-v1";
      material.userData.labPreview = true;
      return material;
   }, []);
   useEffect(() => () => led.dispose(), [led]);
   const station = type === "sensor-02";
   const mode = placement.sensorLedMode ?? "data";
   const wind = sensorWind(placement.sensorWind);
   const [wx, wz] = windDirection();
   const direction = Math.atan2(wx, wz) - (placement.rotationY ?? 0) - Math.PI / 2;
   useFrame((state, dt) => {
      const delta = Math.min(dt, .05);
      time.current += delta;
      const t = time.current;
      const wave = gustAt(t);
      const target = wind === "static" ? 0 : wind === "breeze" ? .65 * (1 + wave * .25)
         : wind === "wind" ? 2.1 * (1 + wave * .15) : .4 + 4.6 * Math.pow(.5 + .5 * Math.sin(t * 1.6), 3);
      velocity.current = MathUtils.damp(velocity.current, target, 1.9, delta);
      if (cups.current) cups.current.rotation.y = (cups.current.rotation.y + velocity.current * Math.PI * delta) % (Math.PI * 2);
      if (vane.current && wind !== "static") {
         const heading = direction - Math.PI / 2 + wave * (wind === "gusts" ? .75 : .16);
         const error = Math.atan2(Math.sin(heading - vane.current.rotation.y), Math.cos(heading - vane.current.rotation.y));
         // Damped bearing inertia: the vane seeks the wind rather than spinning like a rotor.
         vaneVelocity.current += (error * 10 - vaneVelocity.current * 5) * delta;
         vane.current.rotation.y += vaneVelocity.current * delta;
      }
      if (airflow.current) airflow.current.rotation.y = direction + wave * .12;
      const phase = t % 3.1;
      const receiving = phase < .09 || (phase > .19 && phase < .25) || (phase > .39 && phase < .44);
      const intensity = mode === "off" ? 0 : mode === "steady" ? 1 : mode === "blink" ? (t % 1.6 < .8 ? 1 : 0) : receiving ? 1 : .04;
      led.emissiveIntensity = intensity * 2.1;
      led.color.setRGB(.18 + intensity * .58, .006 + intensity * .025, .004);
      motion.current.speed = velocity.current;
      motion.current.strength = Math.min(1, velocity.current * 1.2);
      motion.current.time = t;
      if (station || mode === "data" || mode === "blink") state.invalidate();
   });
   const s = station ? 1 : 1 / .18;
   const ledY = station ? .53 : .5 + .04 * s;
   const ledZ = station ? .025 + .053 : (.053 * s - .08334) * .65;
   return <group name={`${placement.id}-mechanisms`} userData={{ sceneObjectId: placement.id }}
      position={placement.position} rotation={[0, (placement.rotationY ?? 0) + Math.PI / 2, 0]} scale={placement.scale ?? 1} dispose={null}>
      <mesh name="sensor-status-led" geometry={SENSOR_LED_GEOMETRY} material={led}
         position={[0, ledY, ledZ]} scale={[.017 * s, .017 * s, .006 * s * (station ? 1 : .65)]} />
      {station && <>
         <group ref={cups} name="anemometer-own-y-axis" position={[-.065, .958, 0]}>
            <mesh geometry={SENSOR_CUPS.geometry} material={SENSOR_CUPS.material} castShadow receiveShadow />
         </group>
         <group ref={vane} name="vane-own-y-axis" position={[.065, .958, 0]}>
            <mesh geometry={SENSOR_VANE.geometry} material={SENSOR_VANE.material} castShadow receiveShadow />
         </group>
         {placement.sensorWindLines !== false && <group ref={airflow} name="sensor-wind-lines" position={[0, .95, 0]} scale={.23}>
            <FanAtmosphere motion={motion} fanLightOpacity={0} fanDustAmount={0} />
         </group>}
      </>}
   </group>;
}

/** Static bodies are instanced; each device owns independent bearings and LED timing. */
export default function SensorInstances({ type, placements }: { type: SensorType; placements: SensorPlacement[] }) {
   const bodies = type === "sensor-02" ? placements.map(p => ({ ...p, rotationY: (p.rotationY ?? 0) + Math.PI / 2 })) : placements;
   return <group dispose={null}>
      <EnvironmentInstances model={type === "sensor-01" ? SENSOR_CABINET : SENSOR_STATION} placements={bodies} />
      {placements.map(placement => <SensorMotion key={placement.id} type={type} placement={placement} />)}
   </group>;
}
