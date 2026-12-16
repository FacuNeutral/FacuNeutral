import type { SmoothedWeather } from "../weather/useWeatherTransition";
import { useCanvasDebug, debugEffectEnabled } from "../../development/debug/debugOptions";
//* @type Component
//* @context Canvas
//* @utility Balanced scene grade with independent film grain, edge smoothing and optional atmosphere effects.

import { useCallback, useEffect, useMemo, useRef } from "react";
import { extend, useFrame, useThree } from "@react-three/fiber";
import { EffectComposer, FXAA, groupPasses, N8AO, Noise, ToneMapping, Vignette } from "@react-three/postprocessing";
import type { ShaderMaterial, WebGLRenderer, WebGLRenderTarget } from "three";
import { BlendFunction, BloomEffect, ToneMappingMode, type EffectComposer as Composer } from "postprocessing";
import { useScenePreparing } from "../../core/loadingContext";
import { prepareEffectPrograms } from "../../core/prepareEffects";
import type { ReactNode } from "react";
import { resolveTimeOfDay } from "../lighting/timeOfDay";
import { windDirection, windTravel } from "../weather/wind";
import { SunlightGradeEffect } from "./SunlightGradeEffect";
import { sceneEffectLevels } from "./sceneEffectLevels";
import { InfraredVisionEffect } from "./InfraredVisionEffect";
import type { InfraredSettings } from "./infraredVision";
import type { CorralLayout } from "../../scene/assemblies/corralLayout";

type Disposable = { dispose: () => void };
interface AoQuad {
   material: ShaderMaterial;
   render: (renderer: WebGLRenderer) => void;
}
interface AoPass {
   autoDetectTransparency: boolean;
   configuration: { denoiseIterations: number; transparencyAware: boolean; accumulate: boolean };
   render: (renderer: WebGLRenderer, input: WebGLRenderTarget, output: WebGLRenderTarget) => void;
   accumulationQuad: AoQuad;
   effectCompositerQuad: AoQuad;
   copyQuad: AoQuad;
   writeTargetInternal: WebGLRenderTarget;
   accumulationRenderTarget: WebGLRenderTarget;
   outputTargetInternal: WebGLRenderTarget;
   renderToScreen: boolean;
   configureEffectCompositer: (...args: unknown[]) => void;
   dispose: () => void;
   [key: string]: unknown;
}
const activeAoPasses = new Set<AoPass>();

/** Four neighboring texel centers, with bilinear and depth/normal weights.
 * Native N8AO uses a 3x3 gather at full resolution for half-resolution AO.
 * Preserve edge rejection and full-resolution normals with a smaller gather. */
const bilateralGather = /* glsl */ `
   vec2 halfSize = floor(resolution * 0.5);
   vec2 texelPosition = vUv * halfSize - 0.5;
   ivec2 base = ivec2(floor(texelPosition));
   vec2 fraction = fract(texelPosition);
   for (int x = 0; x < 2; x++) {
      for (int y = 0; y < 2; y++) {
         ivec2 p = clamp(base + ivec2(x, y), ivec2(0), ivec2(halfSize) - 1);
         vec2 pUv = (vec2(p) + 0.5) / halfSize;
         float sampleDepth = texelFetch(downsampledDepth, p, 0).x;
         vec4 sampleInfo = texelFetch(tDiffuse, p, 0);
         vec3 normalSample = sampleInfo.gba * 2.0 - 1.0;
         vec3 worldPosSample = getWorldPos(sampleDepth, pUv);
         float tangentPlaneDist = abs(dot(worldPosSample - worldPos, normal));
         vec2 blend = mix(1.0 - fraction, fraction, vec2(float(x), float(y)));
         float weight = blend.x * blend.y * exp(-tangentPlaneDist / distanceFalloffToUse)
            * max(dot(normal, normalSample), 0.0);
         totalWeight += weight;
         texel += sampleInfo * weight;
      }
   }
`;

function configureBilateralUpsampling(pass: AoPass) {
   const material = pass.effectCompositerQuad.material;
   const shader = material.fragmentShader.replace(
      /for\(float x = -1\.0; x <= 1\.0; x\+\+\) \{[\s\S]*?(?=if \(totalWeight == 0\.0\))/,
      bilateralGather,
   );
   if (shader !== material.fragmentShader) {
      material.fragmentShader = shader;
      material.needsUpdate = true;
   }
}

/** Glow is low-frequency: extract and blur it at half the drawing-buffer size.
 * Seven half-size mip levels retain the previous eight-level maximum spread. */
class SceneBloomEffect extends BloomEffect {
   setSize(width: number, height: number) {
      super.setSize(width, height);
      const w = Math.max(1, Math.ceil(width / 2)), h = Math.max(1, Math.ceil(height / 2));
      this.luminancePass.setSize(w, h);
      this.mipmapBlurPass.setSize(w, h);
   }
}
const BloomPass = extend(SceneBloomEffect);

function SceneBloom({ intensity, threshold }: { intensity: number; threshold: number }) {
   const args = useMemo<[ConstructorParameters<typeof BloomEffect>[0]]>(() => [{
      blendFunction: BlendFunction.ADD, mipmapBlur: true, levels: 7,
      intensity, luminanceThreshold: threshold, luminanceSmoothing: 0.25,
   }], [intensity, threshold]);
   return <BloomPass args={args} />;
}

/** N8AO's inherited shallow disposal misses its fullscreen materials and geometry.
 * Dispose only owned resources: depthTexture belongs to the shared composer. */
function configureAo(pass: AoPass | null) {
   if (!pass || activeAoPasses.has(pass)) return;
   activeAoPasses.add(pass);
   pass.autoDetectTransparency = false;
   pass.configuration.transparencyAware = false;
   pass.configuration.denoiseIterations = 1;
   const configureComposite = pass.configureEffectCompositer.bind(pass);
   pass.configureEffectCompositer = (...args) => {
      configureComposite(...args);
      configureBilateralUpsampling(pass);
   };
   configureBilateralUpsampling(pass);
   // This AO is unmounted when disabled, never left as a disabled final pass.
   // The wrapper's unconditional trailing CopyPass is therefore unnecessary.
   groupPasses.delete(pass as unknown as Parameters<typeof groupPasses.delete>[0]);

   // N8AO 2.x copies denoised AO into an accumulation buffer even at frame=0,
   // then composites into a private target and copies that to the composer.
   // With accumulation off both copies are identities. Keep the native AO,
   // denoiser and composition shader, but send their result straight to output.
   const render = pass.render.bind(pass);
   const accumulate = pass.accumulationQuad.render.bind(pass.accumulationQuad);
   const composite = pass.effectCompositerQuad.render.bind(pass.effectCompositerQuad);
   const copy = pass.copyQuad.render.bind(pass.copyQuad);
   let direct = false;
   let destination: WebGLRenderTarget | null = null;
   pass.accumulationQuad.render = renderer => { if (!direct) accumulate(renderer); };
   pass.effectCompositerQuad.render = renderer => {
      if (direct) {
         pass.effectCompositerQuad.material.uniforms.tDiffuse.value = pass.writeTargetInternal.texture;
         renderer.setRenderTarget(destination);
      }
      composite(renderer);
   };
   pass.copyQuad.render = renderer => { if (!direct) copy(renderer); };
   pass.render = (renderer, input, output) => {
      direct = !pass.configuration.accumulate;
      destination = pass.renderToScreen ? null : output;
      const accumulationTarget = pass.accumulationRenderTarget;
      const privateOutput = pass.outputTargetInternal;
      if (direct) {
         // Native render() still binds these targets before the skipped copies.
         // Borrow already allocated targets for those no-op binds, restoring
         // ownership before setSize/dispose. No private GPU buffers are needed.
         pass.accumulationRenderTarget = pass.writeTargetInternal;
         pass.outputTargetInternal = output ?? input;
      }
      try { render(renderer, input, output); }
      finally {
         pass.accumulationRenderTarget = accumulationTarget;
         pass.outputTargetInternal = privateOutput;
         direct = false;
         destination = null;
      }
   };
   pass.dispose = () => {
      if (!activeAoPasses.delete(pass)) return;
      const resources = new Set<Disposable>();
      for (const key of ["writeTargetInternal", "readTargetInternal", "outputTargetInternal", "accumulationRenderTarget",
         "depthDownsampleTarget", "transparencyRenderTargetDWFalse", "transparencyRenderTargetDWTrue", "bluenoise",
         "standardDenoiseMaterial", "neuralDenoiseMaterial"]) {
         const resource = pass[key] as Disposable | null;
         if (resource) resources.add(resource);
      }
      for (const key of ["copyQuad", "accumulationQuad", "effectShaderQuad", "poissonBlurQuad", "effectCompositerQuad", "depthDownsampleQuad", "depthCopyPass"]) {
         const quad = pass[key] as { material: Disposable; _mesh: { geometry: Disposable } } | null;
         if (!quad) continue;
         resources.add(quad.material);
         // N8AO shares one triangle among all its passes and viewport instances.
         if (activeAoPasses.size === 0) resources.add(quad._mesh.geometry);
      }
      resources.forEach(resource => resource.dispose());
      pass.depthTexture = null;
   };
}

/** Mounting owns both the lookup texture and the only per-frame grade callback. */
function SunlightGrade({ intensity, hour, wind, seed = 1, sunColor, sunlight = 1, weather }: SceneEffectsProps) {
   const camera = useThree(state => state.camera);
   const debug = useCanvasDebug();
   const grade = useMemo(() => new SunlightGradeEffect(camera), [camera]);
   const preset = useMemo(() => resolveTimeOfDay(hour), [hour]);
   const strength = sceneEffectLevels(intensity).grade;
   useEffect(() => () => grade.dispose(), [grade]);
   useEffect(() => {
      grade.setSettings({ strength, daylight: (1 - preset.stars) * sunlight, sunColor: sunColor ?? preset.sun.color, sunDirection: preset.sun.position });
   }, [grade, strength, preset, sunlight, sunColor]);
   const [dx, dz] = windDirection(seed);
   useFrame(({ clock }) => {
      grade.uniforms.get("uDaylight")!.value = (1 - preset.stars) * (weather?.sunlight ?? sunlight);
      if (!debugEffectEnabled(debug, "wind")) return;
      const elapsed = clock.getElapsedTime();
      const travel = windTravel(elapsed, wind) * 0.35 + elapsed * 0.08;
      grade.setDrift(dx * travel, dz * travel);
   });
   return <primitive object={grade} dispose={null} />;
}

export interface SceneEffectsProps {
   /** 0–1: scales every effect together. */
   weather?: SmoothedWeather;
   intensity: number;
   aoIntensity?: number;
   hour: number;
   /** Wind slider value; drives cloud and dapple drift. */
   wind: number;
   seed?: number;
   sunColor?: string;
   /** 0–1 multiplier for the dappled sunlight; clouds reduce it. */
   sunlight?: number;
   grain?: number;
   smoothing?: number;
   enabled?: boolean;
   bloom?: boolean;
   children?: ReactNode;
   infraredSources?: ReadonlySet<string>;
   infraredSettings?: InfraredSettings;
   infraredLabels?: ReadonlyMap<string, "ave" | "humano">;
   infraredCorrals?: readonly CorralLayout[];
}

export default function SceneEffects({ intensity, aoIntensity, hour, wind, seed = 1, sunColor, sunlight = 1, grain = 0.18, smoothing = 0.75, enabled = true, bloom = true, children, weather, infraredSources, infraredSettings, infraredLabels, infraredCorrals }: SceneEffectsProps) {
   const debug = useCanvasDebug();
   const effect = (name: Parameters<typeof debugEffectEnabled>[1]) => debugEffectEnabled(debug, name);
   const camera = useThree((state) => state.camera);
   const gl = useThree(state => state.gl), scene = useThree(state => state.scene);
   const preparing = useScenePreparing(), composer = useRef<Composer>(null);
   const prepareLoading = useCallback(async () => {
      if (composer.current) await prepareEffectPrograms(gl, scene, composer.current.passes);
   }, [gl, scene]);
   const preparation = useMemo(() => ({ prepareLoading, prepareLoadingScene: true }), [prepareLoading]);
   const infrared = useMemo(() => infraredSources ? new InfraredVisionEffect(scene, camera, infraredSources, infraredLabels) : null, [scene, camera, infraredSources, infraredLabels]);
   useEffect(() => { if (infrared && infraredSettings) infrared.setSettings(infraredSettings); }, [infrared, infraredSettings]);
   useEffect(() => { infrared?.setCorrals(infraredCorrals ?? []); }, [infrared, infraredCorrals]);
   useEffect(() => () => infrared?.dispose(), [infrared]);
   const levels = sceneEffectLevels(intensity);
   const ao = aoIntensity ?? levels.ao.intensity;

   const hasBloom = enabled && bloom && effect("bloom");
   const hasEffects = hasBloom || (enabled && ["ao", "grade", "vignette"].some(name => effect(name as Parameters<typeof effect>[0])))
      || effect("toneMapping") || (enabled && smoothing > 0 && effect("smoothing")) || (enabled && grain > 0 && effect("grain")) || !!children || !!infrared;
   if (!hasEffects) return null;
   // Evaluate AO and denoising at half size, then reconstruct edges at full size.
   // Switching the pass graph must also replace its RenderPass and camera binding.
   // Reusing the normal compositor can retain a different projection until an effects-mode toggle.
   return <group userData={preparation}><EffectComposer key={infrared ? infraredSettings?.mode ?? "infrared" : "normal"} camera={camera} scene={scene} ref={composer} enabled={!preparing} multisampling={debug?.multisampling ?? 4}>
      {enabled && effect("ao") && ao > 0 && <N8AO ref={configureAo} halfRes quality="performance" aoRadius={levels.ao.radius} distanceFalloff={1} intensity={ao} color="#1b1309" />}
      {enabled && effect("grade") && levels.grade > 0 && <SunlightGrade intensity={intensity} hour={hour} wind={wind} seed={seed} sunColor={sunColor} sunlight={sunlight} weather={weather} />}
      {children}
      {hasBloom && <SceneBloom intensity={levels.bloom.intensity} threshold={levels.bloom.threshold} />}
      {enabled && effect("vignette") && <Vignette darkness={levels.vignette.darkness} offset={levels.vignette.offset} />}
      {effect("toneMapping") && <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />}
      {infrared && <primitive object={infrared} dispose={null} />}
      {enabled && effect("smoothing") && smoothing > 0 && <FXAA opacity={smoothing} />}
      {enabled && effect("grain") && grain > 0 && <Noise blendFunction={BlendFunction.SOFT_LIGHT} opacity={grain * 0.16} />}
   </EffectComposer></group>;
}
