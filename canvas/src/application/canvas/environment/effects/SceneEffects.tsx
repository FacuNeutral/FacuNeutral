//* @type Component
//* @context Canvas
//* @utility Realistic post-processing stack (ambient occlusion, dappled sunlight grade, bloom, vignette, tone mapping) balanced from one intensity value.

import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, N8AO, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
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
}

export default function SceneEffects({ intensity, hour, wind, seed = 1, sunColor, sunlight = 1 }: SceneEffectsProps) {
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
      <N8AO halfRes quality="medium" aoRadius={levels.ao.radius} distanceFalloff={1} intensity={levels.ao.intensity} color="#1b1309" />
      <primitive object={grade} dispose={null} />
      <Bloom mipmapBlur intensity={levels.bloom.intensity} luminanceThreshold={levels.bloom.threshold} luminanceSmoothing={0.25} />
      <Vignette darkness={levels.vignette.darkness} offset={levels.vignette.offset} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
   </EffectComposer>;
}
