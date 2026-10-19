//* @type Component
//* @context Canvas
//* @utility Balanced scene grade with independent film grain, edge smoothing and optional atmosphere effects.

import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, FXAA, N8AO, Noise, ToneMapping, Vignette } from "@react-three/postprocessing";
import { BlendFunction, ToneMappingMode } from "postprocessing";
import type { ReactNode } from "react";
import { resolveTimeOfDay } from "../lighting/timeOfDay";
import { windDirection, windTravel } from "../weather/wind";
import { SunlightGradeEffect } from "./SunlightGradeEffect";
import { sceneEffectLevels } from "./sceneEffectLevels";

export interface SceneEffectsProps {
   /** 0–1: scales every effect together. */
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
}

export default function SceneEffects({ intensity, hour, wind, seed = 1, sunColor, sunlight = 1, grain = 0.18, smoothing = 0.75, enabled = true, children }: SceneEffectsProps) {
   const camera = useThree((state) => state.camera);
   const grade = useMemo(() => new SunlightGradeEffect(camera), [camera]);
   useEffect(() => () => grade.dispose(), [grade]);
   const levels = sceneEffectLevels(intensity);
   const preset = resolveTimeOfDay(hour);
   const daylight = (1 - preset.stars) * sunlight;

   useEffect(() => {
      grade.setSettings({ strength: levels.grade, daylight, sunColor: sunColor ?? preset.sun.color, sunDirection: preset.sun.position });
   }, [grade, levels.grade, daylight, sunColor, preset.sun.color, preset.sun.position]);

   const [dx, dz] = windDirection(seed);
   useFrame(({ clock }) => {
      // Clouds drift slower than the breeze near the ground.
      const travel = windTravel(clock.getElapsedTime(), wind) * 0.35 + clock.getElapsedTime() * 0.08;
      grade.setDrift(dx * travel, dz * travel);
   });

   return <EffectComposer multisampling={4}>
      {enabled && <N8AO halfRes quality="medium" aoRadius={levels.ao.radius} distanceFalloff={1} intensity={levels.ao.intensity} color="#1b1309" />}
      {enabled && <primitive object={grade} dispose={null} />}
      {children}
      {enabled && <Bloom mipmapBlur intensity={levels.bloom.intensity} luminanceThreshold={levels.bloom.threshold} luminanceSmoothing={0.25} />}
      {enabled && <Vignette darkness={levels.vignette.darkness} offset={levels.vignette.offset} />}
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      {enabled && smoothing > 0 && <FXAA opacity={smoothing} />}
      {enabled && grain > 0 && <Noise blendFunction={BlendFunction.SOFT_LIGHT} opacity={grain * 0.16} />}
   </EffectComposer>;
}
