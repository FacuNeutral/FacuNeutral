import type { SmoothedWeather } from "../weather/useWeatherTransition";
import { useCanvasDebug, debugEffectEnabled } from "../../development/debug/debugOptions";
//* @type Component
//* @context Canvas
//* @utility Balanced scene grade with independent film grain, edge smoothing and optional atmosphere effects.

import { useCallback, useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, FXAA, N8AO, Noise, ToneMapping, Vignette } from "@react-three/postprocessing";
import { BlendFunction, ToneMappingMode, type EffectComposer as Composer } from "postprocessing";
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

export interface SceneEffectsProps {
   /** 0–1: scales every effect together. */
   weather?: SmoothedWeather;
   intensity: number;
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
   children?: ReactNode;
   infraredSources?: ReadonlySet<string>;
   infraredSettings?: InfraredSettings;
   infraredLabels?: ReadonlyMap<string, "ave" | "humano">;
   infraredCorrals?: readonly CorralLayout[];
}

export default function SceneEffects({ intensity, hour, wind, seed = 1, sunColor, sunlight = 1, grain = 0.18, smoothing = 0.75, enabled = true, children, weather, infraredSources, infraredSettings, infraredLabels, infraredCorrals }: SceneEffectsProps) {
   const debug = useCanvasDebug();
   const effect = (name: Parameters<typeof debugEffectEnabled>[1]) => debugEffectEnabled(debug, name);
   const camera = useThree((state) => state.camera);
   const gl = useThree(state => state.gl), scene = useThree(state => state.scene);
   const preparing = useScenePreparing(), composer = useRef<Composer>(null);
   const prepareLoading = useCallback(async () => {
      if (composer.current) await prepareEffectPrograms(gl, scene, composer.current.passes);
   }, [gl, scene]);
   const preparation = useMemo(() => ({ prepareLoading, prepareLoadingScene: true }), [prepareLoading]);
   const configureAo = useCallback((pass: { autoDetectTransparency: boolean; configuration: { denoiseIterations: number; transparencyAware: boolean } } | null) => {
      if (!pass) return;
      // Use opaque depth for contact AO. Rain, glass and additive light pools must not
      // trigger two additional full-scene transparency renders on every frame.
      pass.autoDetectTransparency = false;
      pass.configuration.transparencyAware = false;
      pass.configuration.denoiseIterations = 1;
   }, []);
   const grade = useMemo(() => new SunlightGradeEffect(camera), [camera]);
   const infrared = useMemo(() => infraredSources ? new InfraredVisionEffect(scene, camera, infraredSources, infraredLabels) : null, [scene, camera, infraredSources, infraredLabels]);
   useEffect(() => { if (infrared && infraredSettings) infrared.setSettings(infraredSettings); }, [infrared, infraredSettings]);
   useEffect(() => { infrared?.setCorrals(infraredCorrals ?? []); }, [infrared, infraredCorrals]);
   useEffect(() => () => infrared?.dispose(), [infrared]);
   useEffect(() => () => grade.dispose(), [grade]);
   const levels = sceneEffectLevels(intensity);
   const preset = useMemo(() => resolveTimeOfDay(hour), [hour]);
   const daylight = (1 - preset.stars) * sunlight;

   useEffect(() => {
      grade.setSettings({ strength: levels.grade, daylight, sunColor: sunColor ?? preset.sun.color, sunDirection: preset.sun.position });
   }, [grade, levels.grade, daylight, sunColor, preset.sun.color, preset.sun.position]);

   const [dx, dz] = windDirection(seed);
   useFrame(({ clock }) => {
      grade.uniforms.get("uDaylight")!.value = (1 - preset.stars) * (weather?.sunlight ?? sunlight);
      if (!enabled || !effect("grade") || !effect("wind")) return;
      // Clouds drift slower than the breeze near the ground.
      const travel = windTravel(clock.getElapsedTime(), wind) * 0.35 + clock.getElapsedTime() * 0.08;
      grade.setDrift(dx * travel, dz * travel);
   });

   const hasEffects = (enabled && ["ao", "grade", "bloom", "vignette"].some(name => effect(name as Parameters<typeof effect>[0])))
      || effect("toneMapping") || (enabled && smoothing > 0 && effect("smoothing")) || (enabled && grain > 0 && effect("grain")) || !!children || !!infrared;
   if (!hasEffects) return null;
   return <group userData={preparation}><EffectComposer ref={composer} enabled={!preparing} multisampling={debug?.multisampling ?? 4}>
      {enabled && effect("ao") && <N8AO ref={configureAo} halfRes quality="performance" aoRadius={levels.ao.radius} distanceFalloff={1} intensity={levels.ao.intensity} color="#1b1309" />}
      {enabled && effect("grade") && <primitive object={grade} dispose={null} />}
      {children}
      {enabled && effect("bloom") && <Bloom mipmapBlur intensity={levels.bloom.intensity} luminanceThreshold={levels.bloom.threshold} luminanceSmoothing={0.25} />}
      {enabled && effect("vignette") && <Vignette darkness={levels.vignette.darkness} offset={levels.vignette.offset} />}
      {effect("toneMapping") && <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />}
      {infrared && <primitive object={infrared} dispose={null} />}
      {enabled && effect("smoothing") && smoothing > 0 && <FXAA opacity={smoothing} />}
      {enabled && effect("grain") && grain > 0 && <Noise blendFunction={BlendFunction.SOFT_LIGHT} opacity={grain * 0.16} />}
   </EffectComposer></group>;
}
