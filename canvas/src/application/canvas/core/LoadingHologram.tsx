import { createContext, Suspense, useContext, useEffect, useMemo, useRef, type RefObject } from "react";
import { createPortal, useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { AdditiveBlending, Box3, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, OrthographicCamera, Scene, ShaderMaterial, Vector3, WebGLRenderTarget } from "three";
import { henModelUrl } from "../assets/manifest";

interface LoadingHologramState { target: RefObject<HTMLCanvasElement>; progress: number; color: string; complete: boolean }
export const LoadingHologramContext = createContext<LoadingHologramState | null>(null);

const vertexShader = `
   uniform float uTime;
   varying vec3 vPosition;
   varying vec3 vNormal;
   varying vec2 vUv;
   void main() {
      vPosition = position;
      vUv = uv;
      vNormal = normalize(normalMatrix * normal);
      vec3 p = position;
      float glitch = step(4.7, mod(uTime, 5.2));
      p.x += glitch * sin(floor(p.y * 32.0) + uTime * 95.0) * 0.018;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
   }
`;
const fragmentShader = `
   uniform float uTime;
   uniform float uProgress;
   uniform vec3 uColor;
   varying vec3 vPosition;
   varying vec3 vNormal;
   varying vec2 vUv;
   void main() {
      float built = 1.0 - smoothstep(uProgress - 0.008, uProgress + 0.012, vPosition.y);
      float rim = pow(1.0 - abs(normalize(vNormal).z), 2.0);
      float scan = pow(0.5 + 0.5 * sin(vPosition.y * 380.0), 12.0);
      float head = exp(-abs(vPosition.y - uProgress) * 120.0);
      // Moving circles live in the mesh UVs and cannot extend outside its surface.
      vec2 uv = vUv * vec2(3.0, 2.0) - vec2(0.0, uTime * 0.25);
      float circle = 1.0 - smoothstep(0.012, 0.035, abs(length(fract(uv) - 0.5) - 0.32));
      float halo = pow(0.5 + 0.5 * cos((vPosition.y - uTime * 0.22) * 28.0), 28.0);
      float brightness = 0.32 + rim * 0.9 + scan * 0.18 + halo * 0.55 + circle * 0.18 + head * 1.1;
      float alpha = built * (0.43 + rim * 0.4 + head * 0.17) + (1.0 - built) * 0.018;
      gl_FragColor = vec4(uColor * brightness, alpha);
   }
`;

/** The real GLB surface, normalized around its vertical axis with feet at y=0. */
export function LoadingHologramModel({ progress, color }: { progress: number; color: string }) {
   const { scene: source } = useGLTF(henModelUrl);
   const rotation = useRef<Group>(null);
   const time = useRef(0);
   const { geometry, samples } = useMemo(() => {
      source.updateMatrixWorld(true);
      const bounds = new Box3().setFromObject(source), center = bounds.getCenter(new Vector3());
      const height = Math.max(bounds.max.y - bounds.min.y, 0.001);
      const positions: number[] = [], uvs: number[] = [];
      const point = new Vector3();
      source.traverse(object => {
         if (!(object instanceof Mesh)) return;
         const position = object.geometry.getAttribute("position"), uv = object.geometry.getAttribute("uv"), indices = object.geometry.index;
         for (let i = 0; i < (indices?.count ?? position.count); i++) {
            const index = indices ? indices.getX(i) : i;
            point.fromBufferAttribute(position, index).applyMatrix4(object.matrixWorld);
            positions.push((point.x - center.x) / height, (point.y - bounds.min.y) / height, (point.z - center.z) / height);
            uvs.push(uv ? uv.getX(index) : point.x, uv ? uv.getY(index) : point.y);
         }
      });
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
      geometry.setAttribute("uv", new BufferAttribute(new Float32Array(uvs), 2));
      geometry.computeVertexNormals();
      const samples: Vector3[] = [];
      for (let i = 0; i < positions.length; i += 9) {
         samples.push(new Vector3((positions[i] + positions[i + 3] + positions[i + 6]) / 3, (positions[i + 1] + positions[i + 4] + positions[i + 7]) / 3, (positions[i + 2] + positions[i + 5] + positions[i + 8]) / 3));
      }
      return { geometry, samples };
   }, [source]);
   const material = useMemo(() => new ShaderMaterial({ vertexShader, fragmentShader, transparent: true, depthWrite: false, side: DoubleSide,
      uniforms: { uTime: { value: 0 }, uProgress: { value: 0 }, uColor: { value: new Color(color) } } }), []);
   const beams = useMemo(() => new BufferGeometry(), []);
   const sparks = useMemo(() => new BufferGeometry(), []);
   const emitters = useMemo(() => [new Vector3(-0.85, 1.2, 0.55), new Vector3(-0.28, 1.45, -0.2), new Vector3(0.28, 1.45, -0.2), new Vector3(0.85, 1.2, 0.55)], []);
   const beamPositions = useMemo(() => new Float32Array(4 * 12 * 6), []);
   const sparkPositions = useMemo(() => new Float32Array(4 * 12 * 3), []);
   useMemo(() => {
      beams.setAttribute("position", new BufferAttribute(beamPositions, 3));
      sparks.setAttribute("position", new BufferAttribute(sparkPositions, 3));
   }, [beams, sparks, beamPositions, sparkPositions]);
   useEffect(() => () => { geometry.dispose(); material.dispose(); beams.dispose(); sparks.dispose(); }, [geometry, material, beams, sparks]);
   useFrame((_, delta) => {
      const reducedMotion = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
      time.current += reducedMotion ? 0 : Math.min(delta, 0.1);
      const t = time.current, targetBuild = Math.max(0.015, Math.min(1, progress / 100));
      const build = material.uniforms.uProgress.value + (targetBuild - material.uniforms.uProgress.value) * (1 - Math.exp(-delta * 8));
      const yaw = t * Math.PI / 6;
      rotation.current.rotation.y = yaw;
      material.uniforms.uTime.value = t;
      material.uniforms.uProgress.value = build;
      material.uniforms.uColor.value.set(color);
      const candidates = samples.filter(p => Math.abs(p.y - build) < 0.045 && p.x * -Math.sin(yaw) + p.z * Math.cos(yaw) > -0.02);
      const targets = candidates.length ? candidates : samples;
      for (let i = 0; i < 48; i++) {
         const source = emitters[Math.floor(i / 12)];
         const p = targets[(i * 37 + Math.floor(t * 18)) % targets.length];
         const x = p.x * Math.cos(yaw) + p.z * Math.sin(yaw), z = -p.x * Math.sin(yaw) + p.z * Math.cos(yaw);
         beamPositions.set([source.x, source.y, source.z, x, p.y, z], i * 6);
         sparkPositions.set([x, p.y, z], i * 3);
      }
      beams.attributes.position.needsUpdate = true;
      sparks.attributes.position.needsUpdate = true;
   });
   return <group>
      <group ref={rotation}><mesh geometry={geometry} material={material} dispose={null} /></group>
      <lineSegments geometry={beams} frustumCulled={false}><lineBasicMaterial color={color} transparent opacity={0.32} blending={AdditiveBlending} depthWrite={false} /></lineSegments>
      <points geometry={sparks} frustumCulled={false}><pointsMaterial color={color} size={0.018} transparent opacity={0.9} blending={AdditiveBlending} depthWrite={false} /></points>
      {emitters.map((p, i) => <mesh key={i} position={p}><sphereGeometry args={[0.014, 8, 6]} /><meshBasicMaterial color={color} /></mesh>)}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.004, 0]} scale={[1, 0.6, 1]}><circleGeometry args={[0.48, 48]} /><meshBasicMaterial color={color} transparent opacity={0.07} depthWrite={false} /></mesh>
   </group>;
}

/** Reuses the viewport's WebGL context; transfers the small render to the HTML loader. */
export function LoadingHologramRenderer() {
   const state = useContext(LoadingHologramContext);
   return state && !state.complete ? <HologramPass state={state} /> : null;
}

function HologramPass({ state }: { state: LoadingHologramState }) {
   const { gl } = useThree();
   const scene = useMemo(() => new Scene(), []);
   const camera = useMemo(() => {
      const camera = new OrthographicCamera(-1.03, 1.03, 1.52, -0.18, 0.1, 10);
      camera.position.set(0, 0, 4);
      return camera;
   }, []);
   const target = useMemo(() => new WebGLRenderTarget(300, 248), []);
   const pixels = useMemo(() => new Uint8Array(300 * 248 * 4), []);
   const image = useRef<ImageData | null>(null), elapsed = useRef(0);
   const clearColor = useMemo(() => new Color(), []);
   useEffect(() => () => target.dispose(), [target]);
   useFrame((_, delta) => {
      elapsed.current += delta;
      const canvas = state?.target.current;
      if (!canvas || state.complete || elapsed.current < 1 / 24) return;
      elapsed.current = 0;
      const context = canvas.getContext("2d");
      if (!context) return;
      image.current ??= context.createImageData(300, 248);
      const previous = gl.getRenderTarget(), alpha = gl.getClearAlpha(), autoClear = gl.autoClear;
      gl.getClearColor(clearColor);
      try {
         gl.autoClear = true;
         gl.setRenderTarget(target);
         gl.setClearColor(0x000000, 0);
         gl.render(scene, camera);
         gl.readRenderTargetPixels(target, 0, 0, 300, 248, pixels);
      } finally {
         gl.setRenderTarget(previous);
         gl.setClearColor(clearColor, alpha);
         gl.autoClear = autoClear;
      }
      const data = image.current.data;
      for (let y = 0; y < 248; y++) for (let x = 0; x < 300; x++) {
         const from = ((247 - y) * 300 + x) * 4, to = (y * 300 + x) * 4;
         const a = pixels[from + 3], unpremultiply = a ? 255 / a : 0;
         data[to] = pixels[from] * unpremultiply;
         data[to + 1] = pixels[from + 1] * unpremultiply;
         data[to + 2] = pixels[from + 2] * unpremultiply;
         data[to + 3] = a;
      }
      context.putImageData(image.current, 0, 0);
   });
   return createPortal(<Suspense fallback={null}><LoadingHologramModel progress={state.progress} color={state.color} /></Suspense>, scene);
}
