import type { SmoothedWeather } from "./useWeatherTransition";
import type { ComponentProps } from "react";
import { useCanvasDebug, debugEffectEnabled } from "../../development/debug/debugOptions";
//* @type Fragment
//* @context Canvas
//* @utility Very soft linear fog for rainy weather, positioned from the camera distance so only the far side of the scene fades slightly.

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Fog } from "three";
import { resolveTimeOfDay } from "../lighting/timeOfDay";
import { tintForWeather } from "./weatherMode";

function RainFogContent({ color, opacity, size, weather, hour = 12 }: { color: string; opacity: number; size: number; weather?: SmoothedWeather; hour?: number }) {
   const fog = useRef<Fog>(null);
   const skyColor = useMemo(() => resolveTimeOfDay(hour).sky[2], [hour]);

   useFrame(({ camera }) => {
      if (!fog.current) return;
      // The camera is orthographic, so fog depends only on the distance to the scene center.
      const near = Math.max(0, camera.position.length() - size * 0.75);
      fog.current.near = near;
      // Keep the foreground clear and preserve contrast even at maximum intensity.
      // Keep the fog shader variant resident in clear weather to avoid compiling
      // every scene material synchronously when clouds first arrive.
      const strength = weather?.fog ?? opacity;
      if (weather) fog.current.color.set(tintForWeather(skyColor, weather));
      fog.current.far = strength > 0 ? near + (size * 5) / Math.max(0.001, strength) : Number.MAX_SAFE_INTEGER;
   });

   return <fog ref={fog} attach="fog" args={["#ffffff", 1, Number.MAX_SAFE_INTEGER]} color={color} />;
}


export default function RainFog(props: ComponentProps<typeof RainFogContent>) {
   const debug = useCanvasDebug();
   return debugEffectEnabled(debug, "fog") ? <RainFogContent {...props} /> : null;
}
