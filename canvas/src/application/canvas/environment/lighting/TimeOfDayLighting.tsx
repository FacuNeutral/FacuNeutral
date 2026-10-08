//* @type Fragment
//* @context Canvas
//* @utility Sky gradient background plus sun and hemisphere lights for the selected time of day.

import { useEffect, useMemo } from "react";
import { CanvasTexture, SRGBColorSpace } from "three";
import { resolveTimeOfDay } from "./timeOfDay";
import { type WeatherMode, type WeatherSettings, tintForWeather, weatherSettings } from "../weather/weatherMode";

function createSkyTexture(sky: string[], stars: number) {
   const canvas = document.createElement("canvas");
   canvas.width = stars > 0 ? 1024 : 2;
   canvas.height = stars > 0 ? 1024 : 256;
   const context = canvas.getContext("2d");
   if (context) {
      const gradient = context.createLinearGradient(0, 0, 0, canvas.height);
      sky.forEach((color, i) => gradient.addColorStop(i / (sky.length - 1), color));
      context.fillStyle = gradient;
      context.fillRect(0, 0, canvas.width, canvas.height);
      if (stars > 0) {
         // Seeded so the sky is identical on every render.
         let seed = 7;
         const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
         for (let i = 0; i < 260; i++) {
            const y = random() * canvas.height * 0.85;
            const size = random() < 0.12 ? 3 : random() < 0.5 ? 2 : 1;
            context.globalAlpha = (0.5 + random() * 0.5) * stars;
            context.fillStyle = random() < 0.3 ? "#ffe9a8" : "#ffffff";
            context.fillRect(random() * canvas.width, y, size, size);
         }
         context.globalAlpha = 1;
      }
   }
   const texture = new CanvasTexture(canvas);
   texture.colorSpace = SRGBColorSpace;
   return texture;
}

export default function TimeOfDayLighting({ hour, settings, weather }: { hour: number; settings?: { ambient: number; sun: number; color: string; shadows: boolean }; weather?: WeatherMode | WeatherSettings }) {
   const sky = typeof weather === "object" ? weather : weatherSettings(weather);
   const resolved = resolveTimeOfDay(hour);
   const preset = sky.desaturate === 0 && sky.darken === 1 ? resolved : {
      ...resolved,
      sky: resolved.sky.map((color) => tintForWeather(color, sky)) as typeof resolved.sky,
      hemisphere: { ...resolved.hemisphere, sky: tintForWeather(resolved.hemisphere.sky, sky), ground: tintForWeather(resolved.hemisphere.ground, sky) },
   };
   const skyKey = preset.sky.join();
   const starsLevel = Math.round(preset.stars * 20) / 20;
   // eslint-disable-next-line react-hooks/exhaustive-deps
   const texture = useMemo(() => createSkyTexture(preset.sky, starsLevel), [skyKey, starsLevel]);

   useEffect(() => () => texture.dispose(), [texture]);

   return (
      <>
         <primitive object={texture} attach="background" />
         <hemisphereLight args={[preset.hemisphere.sky, preset.hemisphere.ground, preset.hemisphere.intensity * (settings?.ambient ?? 1) * sky.ambient]} />
         <directionalLight
            position={preset.sun.position}
            color={settings?.color ?? preset.sun.color}
            intensity={preset.sun.intensity * (settings?.sun ?? 1) * sky.sun}
            castShadow={settings?.shadows ?? true}
            shadow-mapSize={[2048, 2048]}
            shadow-camera-left={-12}
            shadow-camera-right={12}
            shadow-camera-top={12}
            shadow-camera-bottom={-12}
            shadow-camera-near={0.5}
            shadow-camera-far={40}
            shadow-normalBias={0.03}
            shadow-radius={2.5}
         />
      </>
   );
}
