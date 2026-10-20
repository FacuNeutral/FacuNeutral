import { useCanvasDebug, debugEffectEnabled } from "../../development/debug/debugOptions";
//* @type Fragment
//* @context Canvas
//* @utility Sky gradient background plus sun and hemisphere lights for the selected time of day.

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CanvasTexture, DirectionalLight, HemisphereLight, Object3D, SRGBColorSpace } from "three";
import { resolveTimeOfDay } from "./timeOfDay";
import { type WeatherMode, type WeatherSettings, tintForWeather, weatherSettings } from "../weather/weatherMode";

function drawSky(canvas: HTMLCanvasElement, sky: string[], stars: number) {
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
}

export default function TimeOfDayLighting({ hour, settings, weather, shadowExtent = 12, shadowCenter = [0, 0] }: { hour: number; settings?: { ambient: number; sun: number; color: string; shadows: boolean }; weather?: WeatherMode | WeatherSettings; shadowExtent?: number; shadowCenter?: [number, number] }) {
   const debug = useCanvasDebug();
   const sky = typeof weather === "object" ? weather : weatherSettings(weather);
   const resolved = useMemo(() => resolveTimeOfDay(hour), [hour]);
   const hemisphere = useRef<HemisphereLight>(null);
   const sun = useRef<DirectionalLight>(null);
   const lastSky = useRef("");
   const lastTint = useRef("");
   const preset = resolved;
   const skyKey = preset.sky.join();
   const starsLevel = Math.round(preset.stars * 20) / 20;
   const texture = useMemo(() => {
      const canvas = document.createElement("canvas");
      canvas.width = starsLevel > 0 ? 1024 : 2;
      canvas.height = starsLevel > 0 ? 1024 : 256;
      const result = new CanvasTexture(canvas);
      result.colorSpace = SRGBColorSpace;
      return result;
   }, [starsLevel]);
   useLayoutEffect(() => {
      drawSky(texture.image, skyKey.split(","), starsLevel);
      // eslint-disable-next-line react-hooks/immutability -- Upload the painted sky.
      texture.needsUpdate = true;
      lastSky.current = "";
      lastTint.current = "";
   }, [texture, skyKey, starsLevel]);
   useFrame(() => {
      if (hemisphere.current) {
         hemisphere.current.intensity = preset.hemisphere.intensity * (settings?.ambient ?? 1) * sky.ambient;
      }
      if (sun.current) sun.current.intensity = preset.sun.intensity * (settings?.sun ?? 1) * sky.sun;
      const tintKey = `${hour},${sky.desaturate},${sky.darken}`;
      if (lastTint.current === tintKey) return;
      lastTint.current = tintKey;
      if (hemisphere.current) {
         hemisphere.current.color.set(tintForWeather(preset.hemisphere.sky, sky));
         hemisphere.current.groundColor.set(tintForWeather(preset.hemisphere.ground, sky));
      }
      const colors = preset.sky.map(color => tintForWeather(color, sky));
      const key = colors.join();
      if (lastSky.current !== key) {
         drawSky(texture.image, colors, starsLevel);
         // eslint-disable-next-line react-hooks/immutability -- Upload the repainted Three.js canvas texture.
         texture.needsUpdate = true;
         lastSky.current = key;
      }
   });

   useEffect(() => () => texture.dispose(), [texture]);
   const [cx, cz] = shadowCenter;
   const target = useMemo(() => {
      const object = new Object3D(); object.position.set(cx, 0, cz); return object;
   }, [cx, cz]);
   const distanceScale = Math.max(1, shadowExtent / 8);

   if (!debugEffectEnabled(debug, "lighting")) return <><color attach="background" args={["#7d8b96"]} /><ambientLight intensity={2} /></>;
   return (
      <>
         <primitive object={texture} attach="background" />
         <primitive object={target} />
         <hemisphereLight ref={hemisphere} color={preset.hemisphere.sky} groundColor={preset.hemisphere.ground} intensity={preset.hemisphere.intensity * (settings?.ambient ?? 1) * sky.ambient} />
         <directionalLight ref={sun}
            position={[cx + preset.sun.position[0] * distanceScale, preset.sun.position[1] * distanceScale, cz + preset.sun.position[2] * distanceScale]}
            target={target}
            color={settings?.color ?? preset.sun.color}
            intensity={preset.sun.intensity * (settings?.sun ?? 1) * sky.sun}
            castShadow={debugEffectEnabled(debug, "shadows") && (settings?.shadows ?? true)}
            shadow-mapSize={[debug?.shadowSize ?? 2048, debug?.shadowSize ?? 2048]}
            shadow-camera-left={-shadowExtent}
            shadow-camera-right={shadowExtent}
            shadow-camera-top={shadowExtent}
            shadow-camera-bottom={-shadowExtent}
            shadow-camera-near={0.5}
            shadow-camera-far={shadowExtent * 6 + 40}
            shadow-bias={-0.00015}
            shadow-normalBias={0.018}
            shadow-radius={3}
         />
      </>
   );
}
