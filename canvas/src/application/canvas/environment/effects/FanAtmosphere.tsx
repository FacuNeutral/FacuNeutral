/* eslint-disable react-hooks/immutability -- Three.js uniforms and particle simulation buffers are intentionally mutated inside the frame loop. */
import type { ComponentProps } from "react";
import { useCanvasDebug, debugEffectEnabled } from "../../development/debug/debugOptions";
import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import { Line } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { BufferGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, MathUtils, OrthographicCamera, ShaderMaterial, Vector3, type Material } from "three";

export interface FanMotion { speed: number; strength: number; light: number; time: number }
export interface FanEffectSettings { fanLightOpacity?: number; fanDustAmount?: number }
export const DEFAULT_FAN_LIGHT_OPACITY = 0.3;
export const DEFAULT_FAN_DUST_AMOUNT = 0.35;
const MAX_DUST = 240;
const TRAIL_LENGTH_FRACTION = 0.42;
const TRAIL_TRAVEL_RATE = 1.42;
// Give the longer tail time to clear, preserving the existing head velocity and path size.
const TRAIL_CYCLE_DURATION = (1 + TRAIL_LENGTH_FRACTION + 0.08) / TRAIL_TRAVEL_RATE;
const noise = (seed: number) => MathUtils.euclideanModulo(Math.sin(seed * 127.1 + 7.3) * 43758.5453, 1);

/** Local +Z is the interior side; everything follows the fan's placement and scale. */
function FanAtmosphereContent({ motion, fanLightOpacity = DEFAULT_FAN_LIGHT_OPACITY, fanDustAmount = DEFAULT_FAN_DUST_AMOUNT }: FanEffectSettings & { motion: MutableRefObject<FanMotion> }) {
   const root = useRef<Group>(null);
   const lines = useRef<({ visible: boolean; material: { opacity: number } } | null)[]>([]);
   const visibility = useRef({ startup: 0, third: 0, fourth: 0, count: 2 });
   const cameraVectors = useMemo(() => ({ center: new Vector3(), scale: new Vector3() }), []);
   const phase = useRef(0);
   const dustPhase = useRef(0);
   const paths = useMemo(() => [1.75, 2.05, 1.35, 1.9].map((length, lane) => {
      const angle = Math.PI / 4 + lane * Math.PI / 2;
      return Array.from({ length: 81 }, (_, index) => {
         const t = index / 80;
         const lead = Math.min(t, 0.55);
         const turn = Math.max(0, (t - 0.55) / 0.45) * Math.PI * 2;
         const radius = [0.16, 0.22, 0.12, 0.19][lane];
         const startInset = lane === 1 ? 0.14 * (1 - MathUtils.smoothstep(t, 0, 0.35)) : 0;
         // The entire 360-degree curl returns to its entry point before the tail clears it.
         const z = 0.18 - startInset + (lead * length + Math.sin(turn) * radius * 2.6) * 0.55;
         return new Vector3(
            Math.cos(angle) * (0.32 + lead * 0.12) + (1 - Math.cos(turn)) * radius * (lane % 2 ? -1 : 1),
            Math.sin(angle) * (0.32 + lead * 0.09) - z * 0.14 + (1 - Math.cos(turn)) * radius * (lane % 2 ? -1 : 1), z,
         );
      });
   }), []);
   const lengths = useMemo(() => paths.map((points) => points.reduce((sum, point, i) => sum + (i ? point.distanceTo(points[i - 1]) : 0), 0)), [paths]);
   const trailUniforms = useMemo(() => lengths.map((length) => ({
      trailHead: { value: -length }, trailTail: { value: -length }, trailFeather: { value: length * 0.035 },
   })), [lengths]);
   const trailShaders = useMemo(() => trailUniforms.map((uniforms): Material["onBeforeCompile"] => (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.fragmentShader = `uniform float trailHead; uniform float trailTail; uniform float trailFeather;\n${shader.fragmentShader}`
         .replace("gl_FragColor = diffuseColor;", `
            float tailFade = smoothstep(trailTail, trailTail + trailFeather * 3.0, vLineDistance);
            float headFade = 1.0 - smoothstep(trailHead - trailFeather, trailHead, vLineDistance);
            diffuseColor.a *= tailFade * headFade;
            gl_FragColor = diffuseColor;`);
   }), [trailUniforms]);
   const resources = useMemo(() => {
      const beamGeometry = new CylinderGeometry(0.95, 0.44, 2.2, 64, 1, true);
      beamGeometry.rotateX(Math.PI / 2); beamGeometry.translate(0, 0, 1.25);
      const beamMaterial = new ShaderMaterial({
         transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false,
         uniforms: { intensity: { value: 0 } },
         vertexShader: `varying vec2 beamUv; varying vec3 viewNormal; varying vec3 viewDirection;
            void main() { beamUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.0);
               viewNormal = normalize(normalMatrix * normal); viewDirection = normalize(-p.xyz);
               gl_Position = projectionMatrix * p; }`,
         fragmentShader: `uniform float intensity; varying vec2 beamUv; varying vec3 viewNormal; varying vec3 viewDirection;
            void main() { float edge = smoothstep(0.0, 0.6, abs(dot(normalize(viewNormal), normalize(viewDirection))));
               float ends = smoothstep(0.0, 0.14, beamUv.y) * (1.0 - smoothstep(0.5, 1.0, beamUv.y));
               gl_FragColor = vec4(1.0, 0.83, 0.53, intensity * edge * ends * 0.36); }`,
      });
      const dustGeometry = new BufferGeometry();
      dustGeometry.setAttribute("position", new Float32BufferAttribute(new Float32Array(MAX_DUST * 3), 3));
      dustGeometry.setAttribute("seed", new Float32BufferAttribute(Array.from({ length: MAX_DUST }, (_, i) => noise(i + 1)), 1));
      const dustMaterial = new ShaderMaterial({
         transparent: true, depthWrite: false, toneMapped: false,
         uniforms: { intensity: { value: 0 } },
         vertexShader: `attribute float seed; varying float sparkle; varying float distanceFade;
            void main() { sparkle = 0.35 + seed * 0.65; distanceFade = smoothstep(0.12, 0.4, position.z) * (1.0 - smoothstep(1.4, 2.35, position.z));
               gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = 1.2 + seed * 1.8; }`,
         fragmentShader: `uniform float intensity; varying float sparkle; varying float distanceFade;
            void main() { float r = length(gl_PointCoord - 0.5) * 2.0;
               gl_FragColor = vec4(1.0, 0.87, 0.62, (1.0 - smoothstep(0.15, 1.0, r)) * sparkle * distanceFade * intensity); }`,
      });
      // Appearance tuning must not clone these locally animated shader uniforms.
      beamMaterial.userData.labPreview = dustMaterial.userData.labPreview = true;
      return { beamGeometry, beamMaterial, dustGeometry, dustMaterial };
   }, []);
   useEffect(() => () => Object.values(resources).forEach((resource) => resource.dispose()), [resources]);
   useFrame((state, delta) => {
      const { speed, strength, light } = motion.current;
      const detail = visibility.current;
      if (root.current) {
         root.current.getWorldPosition(cameraVectors.center);
         root.current.getWorldScale(cameraVectors.scale);
         const depth = -cameraVectors.center.applyMatrix4(state.camera.matrixWorldInverse).z;
         const distance = state.camera instanceof OrthographicCamera ? 1 : Math.max(0.01, depth);
         const diameter = Math.max(cameraVectors.scale.x, cameraVectors.scale.y, cameraVectors.scale.z);
         const screenFraction = 0.5 * state.camera.projectionMatrix.elements[5] * diameter / distance;
         // Match the reference framing: distant overview -> 2, middle view -> 3, closer view -> 4.
         // Relative screen size handles orthographic zoom and different viewport resolutions.
         if (screenFraction > 0.11) detail.count = 4;
         else if (screenFraction < 0.075) detail.count = 2;
         else if ((detail.count === 2 && screenFraction > 0.085) || (detail.count === 4 && screenFraction < 0.10)) detail.count = 3;
      }
      detail.startup = MathUtils.damp(detail.startup, strength, 1.8, delta);
      detail.third = MathUtils.damp(detail.third, detail.count >= 3 ? 1 : 0, 4, delta);
      detail.fourth = MathUtils.damp(detail.fourth, detail.count >= 4 ? 1 : 0, 4, delta);
      const startupOpacity = MathUtils.smoothstep(detail.startup, 0.02, 1);
      phase.current = strength < 0.001 ? 0 : phase.current + delta * (0.15 + speed * 0.2);
      lines.current.forEach((line, index) => {
         if (!line) return;
         const age = phase.current - index * 0.22;
         const progress = Math.max(0, age) % TRAIL_CYCLE_DURATION;
         // The head travels beyond the end far enough for the complete tail to disappear.
         const head = (progress * TRAIL_TRAVEL_RATE - 0.04) * lengths[index];
         trailUniforms[index].trailHead.value = head;
         trailUniforms[index].trailTail.value = head - lengths[index] * TRAIL_LENGTH_FRACTION;
         const detailOpacity = index % 2 === 0 ? 1 : index === 1 ? detail.third : detail.fourth;
         line.material.opacity = (age >= 0 ? 1 : 0) * startupOpacity * detailOpacity * 0.62;
         line.visible = line.material.opacity > 0.001;
      });
      resources.beamMaterial.uniforms.intensity.value = light * fanLightOpacity;
      resources.dustMaterial.uniforms.intensity.value = light * strength * Math.sqrt(fanLightOpacity) * 0.8;
      if (strength < 0.001) return;
      dustPhase.current += delta * (0.018 + speed * 0.045);
      const positions = resources.dustGeometry.getAttribute("position");
      const count = Math.round(MathUtils.clamp(fanDustAmount, 0, 1) * MAX_DUST);
      resources.dustGeometry.setDrawRange(0, count);
      for (let i = 0; i < count; i++) {
         const t = (noise(i + 11) + dustPhase.current * (0.65 + noise(i + 21) * 0.5)) % 1;
         const z = 0.18 + t * 2.15, radius = Math.sqrt(noise(i + 31)) * (0.38 + t * 0.48);
         const angle = noise(i + 41) * Math.PI * 2 + Math.sin(dustPhase.current + i) * 0.13;
         positions.setXYZ(i, Math.cos(angle) * radius, Math.sin(angle) * radius - z * 0.14, z);
      }
      positions.needsUpdate = true;
   });
   return <group ref={root} name="fan-atmosphere">
      {paths.map((points, index) => <Line key={index} ref={(line) => { lines.current[index] = line; }}
         points={points} color="#fff4dc" lineWidth={1.1} transparent opacity={0}
         dashed dashSize={lengths[index] + 1} gapSize={20} depthWrite={false} toneMapped={false} raycast={() => null}
         onBeforeCompile={trailShaders[index]} customProgramCacheKey={() => "fan-moving-trail-v1"} userData={{ labPreview: true }} />)}
      <group rotation={[0.14, 0, 0]}>
         <mesh name="fan-warm-beam" geometry={resources.beamGeometry} material={resources.beamMaterial} raycast={() => null} />
      </group>
      <points name="fan-dust" geometry={resources.dustGeometry} material={resources.dustMaterial} frustumCulled={false} raycast={() => null} />
   </group>;
}

export default function FanAtmosphere(props: ComponentProps<typeof FanAtmosphereContent>) {
   const debug = useCanvasDebug();
   return debugEffectEnabled(debug, "fanEffects") ? <FanAtmosphereContent {...props} /> : null;
}
