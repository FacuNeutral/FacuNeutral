import { createContext, Suspense, useContext, useEffect, useMemo, useRef, type RefObject } from "react";
import { createPortal, useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { AdditiveBlending, Box3, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, OrthographicCamera, Scene, ShaderMaterial, SRGBColorSpace, Vector3, WebGLRenderTarget } from "three";
import { henModelUrl } from "../assets/manifest";
import { DEFAULT_LOADING, type LoadingSettings } from "./loadingPolicy";
import { createHenRig } from "../objects/entities/chicken/henRig";
import { applyHenAnimation } from "../objects/entities/chicken/useHenAnimation";

import { N8AOPostPass } from "n8ao";
import type { AtmosphereSettings } from "../data/scenarioSchema";
import { TIME_OF_DAY_PRESETS } from "../environment/lighting/timeOfDay";
import { resolveAtmosphere } from "../environment/atmosphere";
import { SunlightGradeEffect } from "../environment/effects/SunlightGradeEffect";
import { sceneEffectLevels } from "../environment/effects/sceneEffectLevels";
import { BlendFunction, BloomEffect, CopyPass, EffectComposer, EffectPass, FXAAEffect, NoiseEffect, RenderPass, ToneMappingEffect, ToneMappingMode, VignetteEffect } from "postprocessing";

interface LoadingHologramState { target: RefObject<HTMLCanvasElement>; progress: number; color: string; secondaryColor?: string; finishing?: boolean; complete: boolean; settings?: LoadingSettings; atmosphere?: AtmosphereSettings; direct?: boolean; onFinished?: () => void }
export const LoadingHologramContext = createContext<LoadingHologramState | null>(null);

const vertexShader = `
   uniform float uTime;
   varying vec3 vPosition;
   varying vec3 vNormal;
   varying vec2 vUv;
   void main() {
      vUv = uv;
      vec3 surfaceNormal = normal;
      vec4 p = vec4(position, 1.0);
      #ifdef USE_INSTANCING
         mat3 instanceNormal = mat3(instanceMatrix);
         surfaceNormal /= vec3(dot(instanceNormal[0], instanceNormal[0]), dot(instanceNormal[1], instanceNormal[1]), dot(instanceNormal[2], instanceNormal[2]));
         surfaceNormal = instanceNormal * surfaceNormal;
         p = instanceMatrix * p;
      #endif
      vPosition = p.xyz;
      vNormal = normalize(normalMatrix * surfaceNormal);
      float glitch = step(4.7, mod(uTime, 5.2));
      p.x += glitch * sin(floor(p.y * 32.0) + uTime * 95.0) * 0.018;
      gl_Position = projectionMatrix * modelViewMatrix * p;
   }
`;
const fragmentShader = `
   uniform float uTime;
   uniform float uProgress;
   uniform float uBrightness;
   uniform vec3 uColor;
   uniform vec3 uSecondaryColor;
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
      float wave = 0.5 + 0.5 * sin(vPosition.y * 8.0 + vPosition.x * 3.0 - uTime * 2.0);
      vec3 gradient = mix(uColor, uSecondaryColor, wave);
      gl_FragColor = vec4(gradient * brightness * uBrightness, alpha);
   }
`;

/** The real GLB surface, normalized around its vertical axis with feet at y=0. */
export function LoadingHologramModel({ progress, color, secondaryColor = DEFAULT_LOADING.secondaryColor, finishing = false, settings = DEFAULT_LOADING, onFinished, onExitProgress, exitPreview }: { settings?: LoadingSettings; progress: number; color: string; secondaryColor?: string; finishing?: boolean; onFinished?: () => void; onExitProgress?: (progress: number, opacity: number) => void; exitPreview?: number }) {
   const { scene: source } = useGLTF(henModelUrl);
   const departure = useRef<Group>(null);
   const exitTime = useRef(0), exitYaw = useRef<number | null>(null), exitDone = useRef(false);
   const previewTime = (exitPreview ?? 0) * 2;
   const rig = useMemo(() => {
      const rig = createHenRig(source);
      // Render the textured bird on its own layer; fade the composed image instead of its feathers.
      for (const mesh of rig.meshes) if (exitPreview === undefined) mesh.layers.set(1);
      if (exitPreview !== undefined) {
         applyHenAnimation(rig, "peck", previewTime);
         rig.model.updateMatrixWorld(true);
         for (const mesh of rig.meshes) { mesh.skeleton.update(); mesh.computeBoundingBox(); }
      }
      return rig;
   }, [source, exitPreview, previewTime]);
   useEffect(() => () => rig.dispose(), [rig]);
   const rotation = useRef<Group>(null);
   const floating = useRef<Group>(null);
   const beamMaterial = useRef<import("three").LineBasicMaterial>(null);
   const sparkMaterial = useRef<import("three").PointsMaterial>(null);
   const emitterMaterial = useRef<import("three").MeshBasicMaterial>(null);
   const accent = useMemo(() => new Color(color), []);
   const targetColor = useMemo(() => new Color(), []);
   const waveColor = useMemo(() => new Color(), []);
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
      uniforms: { uTime: { value: 0 }, uProgress: { value: Math.max(0.015, progress / 100) }, uBrightness: { value: 1 }, uColor: { value: new Color(color) }, uSecondaryColor: { value: new Color(secondaryColor) } } }), []);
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
      if (finishing && departure.current) {
         exitTime.current = exitPreview === undefined ? Math.min(2, exitTime.current + Math.min(delta, 0.1)) : exitPreview * 2;
         const elapsed = exitTime.current;

         const orient = Math.min(1, elapsed / 0.3);
         exitYaw.current ??= Math.atan2(Math.sin(yaw), Math.cos(yaw));
         departure.current.rotation.y = exitYaw.current * (1 - orient * orient * (3 - 2 * orient));
         applyHenAnimation(rig, reducedMotion ? "idle" : "peck", elapsed);
         departure.current.position.set(0, 0, 0);
         departure.current.scale.setScalar(1);
         rotation.current.rotation.y = departure.current.rotation.y;
         departure.current.visible = elapsed < 2;
         onExitProgress?.(elapsed / 2, 1);
         if (elapsed >= 2 && !exitDone.current && exitPreview === undefined) {
            exitDone.current = true;
            onFinished?.();
         }
      }
      material.uniforms.uTime.value = t;
      material.uniforms.uProgress.value = build;
      accent.lerp(targetColor.set(finishing ? secondaryColor : color), 1 - Math.exp(-delta * 4));
      waveColor.copy(accent).lerp(targetColor.set("#ffffff"), finishing ? 0.08 : 0.35);
      material.uniforms.uColor.value.copy(accent);
      material.uniforms.uSecondaryColor.value.copy(waveColor);
      beamMaterial.current?.color.copy(accent);
      sparkMaterial.current?.color.copy(accent);
      emitterMaterial.current?.color.copy(accent);
      if (floating.current) floating.current.position.y = finishing ? 0 : Math.sin(t * 1.25) * 0.025;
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
      <LoadingPlatformLighting settings={settings} daylight={finishing} />
      <group ref={floating}>
         <group ref={rotation}>
            <mesh visible={!finishing} geometry={geometry} material={material} dispose={null} />
         </group>
         <group ref={departure} visible={finishing}><primitive object={rig.model} dispose={null} /></group>
         {!finishing && <group>
         <lineSegments geometry={beams} frustumCulled={false}><lineBasicMaterial ref={beamMaterial} color={color} transparent opacity={0.32} blending={AdditiveBlending} depthWrite={false} /></lineSegments>
         <points geometry={sparks} frustumCulled={false}><pointsMaterial ref={sparkMaterial} color={color} size={0.018} transparent opacity={0.9} blending={AdditiveBlending} depthWrite={false} /></points>
         <instancedMesh args={[undefined, undefined, emitters.length]} ref={mesh => {
            if (!mesh) return;
            const transform = new Group();
            emitters.forEach((position, i) => { transform.position.copy(position); transform.updateMatrix(); mesh.setMatrixAt(i, transform.matrix); });
            mesh.instanceMatrix.needsUpdate = true;
         }}><sphereGeometry args={[0.014, 8, 6]} /><meshBasicMaterial ref={emitterMaterial} color={color} /></instancedMesh>
         </group>}
      </group>
   </group>;
}

/** Reuses the scene's night palette, with independently editable light tones. */
function LoadingPlatformLighting({ settings, daylight = false }: { settings: LoadingSettings; daylight?: boolean }) {
   const night = TIME_OF_DAY_PRESETS.night;
   if (daylight) {
      const day = TIME_OF_DAY_PRESETS.day;
      return <group>
         <hemisphereLight layers-mask={3} color={day.hemisphere.sky} groundColor={day.hemisphere.ground} intensity={day.hemisphere.intensity} />
         <directionalLight layers-mask={3} position={day.sun.position} color={day.sun.color} intensity={day.sun.intensity} />
      </group>;
   }
   return <group>
      <hemisphereLight color={settings.ambientLightColor ?? night.hemisphere.sky} groundColor={night.hemisphere.ground} intensity={night.hemisphere.intensity * 0.55} />
      <directionalLight position={[3, 5, -3]} color={settings.keyLightColor ?? night.sun.color} intensity={night.sun.intensity} />
      <pointLight position={[-1.5, 1.8, 2]} color={settings.fillLightColor ?? DEFAULT_LOADING.fillLightColor} intensity={3} distance={6} />
      <pointLight position={[1.5, 1.4, -1]} color={settings.rimLightColor ?? DEFAULT_LOADING.rimLightColor} intensity={4} distance={5} />
   </group>;
}

/** Reuses the viewport's WebGL context; transfers the small render to the HTML loader. */
export function LoadingHologramRenderer() {
   const state = useContext(LoadingHologramContext);
   return state && !state.complete ? <HologramPass state={state} /> : null;
}

function HologramPass({ state }: { state: LoadingHologramState }) {
   const { gl } = useThree();
   const departureProgress = useRef(0);
   const departureOpacity = useRef(1);
   const scene = useMemo(() => new Scene(), []);
   const camera = useMemo(() => {
      const camera = new OrthographicCamera(-1.38, 1.38, 1.15, -1.15, 0.1, 10);
      camera.position.set(0, 1.6, 4);
      camera.lookAt(0, 0.5, 0);
      camera.updateMatrixWorld();
      return camera;
   }, []);
   const target = useMemo(() => {
      const target = new WebGLRenderTarget(480, 400);
      target.texture.colorSpace = SRGBColorSpace;
      return target;
   }, []);
   // The loader shares the viewport renderer, but its effects stay in small offscreen buffers.
   const pipeline = useMemo(() => {
      if (state.direct) return null;
      const autoClear = gl.autoClear;
      const toneMapping = gl.toneMapping;
      const composer = new EffectComposer(gl);
      composer.autoRenderToScreen = false;
      composer.inputBuffer.setSize(480, 400); composer.outputBuffer.setSize(480, 400);
      const effects = resolveAtmosphere(state.atmosphere).effects;
      const levels = sceneEffectLevels(effects.intensity);
      const grade = new SunlightGradeEffect(camera);
      grade.setSettings({ strength: levels.grade, daylight: 0, sunColor: TIME_OF_DAY_PRESETS.night.sun.color, sunDirection: TIME_OF_DAY_PRESETS.night.sun.position });
      const noise = new NoiseEffect({ blendFunction: BlendFunction.SOFT_LIGHT });
      noise.blendMode.opacity.value = (effects.grain ?? 0.18) * 0.16;
      composer.addPass(new RenderPass(scene, camera));
      if (effects.enabled && (effects.aoIntensity ?? levels.ao.intensity) > 0) {
         const ao = new N8AOPostPass(scene, camera);
         Object.assign(ao.configuration, { halfRes: true, aoRadius: levels.ao.radius, distanceFalloff: 1, intensity: effects.aoIntensity ?? levels.ao.intensity,
            color: new Color("#1b1309"), denoiseIterations: 1, transparencyAware: false });
         ao.autoDetectTransparency = false;
         ao.setQualityMode("Performance");
         composer.addPass(ao);
      }
      composer.addPass(new EffectPass(camera,
         ...(effects.enabled ? [grade,
            new BloomEffect({ mipmapBlur: true, intensity: levels.bloom.intensity, luminanceThreshold: levels.bloom.threshold, luminanceSmoothing: 0.25 }),
            new VignetteEffect({ darkness: levels.vignette.darkness, offset: levels.vignette.offset })] : []),
         new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }),
         ...(effects.enabled && (effects.smoothing ?? 0.75) > 0 ? [new FXAAEffect()] : []),
         ...(effects.enabled && (effects.grain ?? 0.18) > 0 ? [noise] : [])));
      // Unused effects also own GPU materials and need explicit disposal.
      if (!effects.enabled) grade.dispose();
      if (!effects.enabled || effects.grain === 0) noise.dispose();
      composer.addPass(new CopyPass(target, false));
      // Resize targets only: composer.setSize would also resize the shared visible canvas.
      composer.inputBuffer.setSize(480, 400); composer.outputBuffer.setSize(480, 400);
      composer.passes.forEach(pass => pass.setSize(480, 400));
      gl.autoClear = autoClear; gl.toneMapping = toneMapping;
      return { composer, grade, levels };
   }, [gl, scene, camera, target, state.atmosphere, state.direct]);
   const pixels = useMemo(() => new Uint8Array(480 * 400 * 4), []);
   const floorPixels = useMemo(() => new Uint8Array(480 * 400 * 4), []);
   const image = useRef<ImageData | null>(null), elapsed = useRef(0);
   const clearColor = useMemo(() => new Color(), []);
   useEffect(() => () => { target.dispose(); pipeline?.composer.dispose(); }, [target, pipeline]);
   useFrame((_, delta) => {
      elapsed.current += delta;
      const canvas = state?.target.current;
      if (!canvas || state.complete || elapsed.current < 1 / 24) return;
      elapsed.current = 0;
      const context = canvas.getContext("2d");
      if (!context) return;
      image.current ??= context.createImageData(480, 400);
      const preset = TIME_OF_DAY_PRESETS[state.finishing ? "day" : "night"];
      pipeline?.grade.setSettings({ strength: pipeline.levels.grade, daylight: state.finishing ? 1 : 0, sunColor: preset.sun.color, sunDirection: preset.sun.position });
      // Keep the hen centered while it pecks in place.
      const lift = 0;
      camera.position.y = 1.6 + lift;
      camera.lookAt(0, 0.5 + lift, 0);
      camera.updateMatrixWorld();
      const previous = gl.getRenderTarget(), alpha = gl.getClearAlpha(), autoClear = gl.autoClear;
      gl.getClearColor(clearColor);
      try {
         gl.autoClear = true;
         gl.setRenderTarget(target);
         gl.setClearColor(0x000000, 0);
         camera.layers.set(0);
         if (pipeline) pipeline.composer.render(1 / 24);
         else gl.render(scene, camera);
         gl.readRenderTargetPixels(target, 0, 0, 480, 400, pixels);
         if (state.finishing) {
            floorPixels.set(pixels);
            camera.layers.set(1);
            if (pipeline) pipeline.composer.render(1 / 24);
            else gl.render(scene, camera);
            gl.readRenderTargetPixels(target, 0, 0, 480, 400, pixels);
            const opacity = departureOpacity.current;
            // Source-over compositing fades the complete textured silhouette smoothly.
            for (let i = 0; i < pixels.length; i += 4) {
               const alpha = pixels[i + 3] / 255 * opacity;
               for (let channel = 0; channel < 3; channel++) pixels[i + channel] = pixels[i + channel] * opacity + floorPixels[i + channel] * (1 - alpha);
               pixels[i + 3] = alpha * 255 + floorPixels[i + 3] * (1 - alpha);
            }
         }
      } finally {
         camera.layers.set(0);
         gl.setRenderTarget(previous);
         gl.setClearColor(clearColor, alpha);
         gl.autoClear = autoClear;
      }
      const data = image.current.data;
      for (let y = 0; y < 400; y++) for (let x = 0; x < 480; x++) {
         const from = ((399 - y) * 480 + x) * 4, to = (y * 480 + x) * 4;
         const a = pixels[from + 3], unpremultiply = a ? 255 / a : 0;
         data[to] = pixels[from] * unpremultiply;
         data[to + 1] = pixels[from + 1] * unpremultiply;
         data[to + 2] = pixels[from + 2] * unpremultiply;
         data[to + 3] = a;
      }
      context.putImageData(image.current, 0, 0);
   });
   return createPortal(<Suspense fallback={null}><LoadingHologramModel progress={state.progress} color={state.color} secondaryColor={state.secondaryColor} finishing={state.finishing} settings={state.settings} onFinished={state.onFinished} onExitProgress={(value, opacity) => { departureProgress.current = value; departureOpacity.current = opacity; }} /></Suspense>, scene, { camera });
}
