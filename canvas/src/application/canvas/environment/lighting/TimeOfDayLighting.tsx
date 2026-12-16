import { useCanvasDebug, debugEffectEnabled } from "../../development/debug/debugOptions";
//* @type Fragment
//* @context Canvas
//* @utility Sky gradient background plus sun and hemisphere lights for the selected time of day.

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { CanvasTexture, Color, DirectionalLight, HemisphereLight, Object3D, ShaderChunk, SRGBColorSpace, type Texture } from "three";
import { resolveLighting, resolveTimeOfDay, skyGradientColors, UNLIT_SKY_COLOR } from "./timeOfDay";
import { setProfileGrassHue, setTreeNightWeight } from "../../state/terrainTextureTuning";
import { type WeatherMode, type WeatherSettings, tintForWeather, weatherSettings } from "../weather/weatherMode";

// Preserve Three's five-tap Vogel PCF pattern exactly, rotating a constant disk
// instead of evaluating sin/cos for each tap in every shadow-receiving pixel.
// ShaderChunk is shared by Three's built-in materials; install before compilation.
// Matching the native calls also makes this idempotent across Vite hot reloads.
const vogelCall = /vogelDiskSample\(\s*([0-4]),\s*5,\s*phi\s*\)/g;
if (ShaderChunk.shadowmap_pars_fragment.match(vogelCall)?.length === 10) {
   ShaderChunk.shadowmap_pars_fragment = ShaderChunk.shadowmap_pars_fragment
      .replace(/float phi = interleavedGradientNoise\( gl_FragCoord.xy \) \* PI2;/g,
         "$&\n mat2 poultryShadowRotation = mat2(cos(phi), sin(phi), -sin(phi), cos(phi));")
      .replace(vogelCall, (_call, index: string) => {
         const sample = Number(index), angle = 2.399963229728653 * sample;
         const radius = Math.sqrt((sample + 0.5) / 5);
         return `(poultryShadowRotation * vec2(${(radius * Math.cos(angle)).toFixed(12)}, ${(radius * Math.sin(angle)).toFixed(12)}))`;
      });
}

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

interface LightingProps {
   hour: number;
   settings?: { ambient: number; sun: number; color: string; shadows: boolean; grassHue?: number; grassHueIntensity?: number; cropGrassTintInfluence?: number };
   weather?: WeatherMode | WeatherSettings;
   shadowExtent?: number;
   shadowCenter?: [number, number];
   onSkyGradient?: (colors: string[]) => void;
}

function useSceneBackground(background: Color | Texture) {
   const scene = useThree(state => state.scene);
   useLayoutEffect(() => {
      const previous = scene.background;
      // eslint-disable-next-line react-hooks/immutability -- Bind to the Three.js scene even inside a group.
      scene.background = background;
      return () => { scene.background = previous; };
   }, [scene, background]);
}

export function UnlitLighting({ onSkyGradient }: Pick<LightingProps, "onSkyGradient"> = {}) {
   const background = useMemo(() => new Color(UNLIT_SKY_COLOR), []);
   useSceneBackground(background);
   useLayoutEffect(() => { onSkyGradient?.([UNLIT_SKY_COLOR]); }, [onSkyGradient]);
   return <ambientLight intensity={2} />;
}

export default function TimeOfDayLighting(props: LightingProps) {
   const debug = useCanvasDebug();
   const grassHue = props.settings?.grassHue ?? resolveLighting(props.hour).grassHue;
   const grassHueIntensity = props.settings?.grassHueIntensity ?? resolveLighting(props.hour).grassHueIntensity;
   const cropGrassTintInfluence = props.settings?.cropGrassTintInfluence ?? resolveLighting(props.hour).cropGrassTintInfluence;
   const nightWeight = resolveTimeOfDay(props.hour).stars;
   useLayoutEffect(() => {
      setProfileGrassHue(grassHue, grassHueIntensity, cropGrassTintInfluence);
      return () => setProfileGrassHue(0);
   }, [grassHue, grassHueIntensity, cropGrassTintInfluence]);
   useLayoutEffect(() => {
      setTreeNightWeight(nightWeight);
      return () => setTreeNightWeight(0);
   }, [nightWeight]);
   // Disabled lighting never constructs a sky texture or subscribes to frames.
   return debugEffectEnabled(debug, "lighting") ? <ActiveLighting {...props} />
      : <UnlitLighting onSkyGradient={props.onSkyGradient} />;
}

function ActiveLighting({ hour, settings, weather, shadowExtent = 12, shadowCenter = [0, 0], onSkyGradient }: LightingProps) {
   const debug = useCanvasDebug();
   const sky = typeof weather === "object" ? weather : weatherSettings(weather);
   const resolved = useMemo(() => resolveTimeOfDay(hour), [hour]);
   const hemisphere = useRef<HemisphereLight>(null);
   const sun = useRef<DirectionalLight>(null);
   const shadows = debugEffectEnabled(debug, "shadows") && (settings?.shadows ?? true);
   const shadowSize = debug?.shadowSize ?? 2048;
   const shadowElapsed = useRef(0);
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
   useSceneBackground(texture);
   useLayoutEffect(() => {
      drawSky(texture.image, skyKey.split(","), starsLevel);
      // eslint-disable-next-line react-hooks/immutability -- Upload the painted sky.
      texture.needsUpdate = true;
      lastSky.current = "";
      lastTint.current = "";
   }, [texture, skyKey, starsLevel]);
   useFrame((_, delta) => {
      if (hemisphere.current) {
         hemisphere.current.intensity = preset.hemisphere.intensity * (settings?.ambient ?? 1) * sky.ambient;
      }
      if (sun.current) {
         sun.current.intensity = preset.sun.intensity * (settings?.sun ?? 1) * sky.sun;
         // Keep the full-resolution filtered map, but refresh moving shadows at 30 Hz.
         // The first frame and frames below 30 FPS always receive a fresh map.
         if (shadows) {
            shadowElapsed.current += delta;
            if (!sun.current.shadow.map || shadowElapsed.current >= 1 / 30) {
               sun.current.shadow.needsUpdate = true;
               shadowElapsed.current %= 1 / 30;
            }
         }
      }
      const tintKey = `${hour},${sky.desaturate},${sky.skyDesaturate},${sky.darken}`;
      if (lastTint.current === tintKey) return;
      lastTint.current = tintKey;
      if (hemisphere.current) {
         hemisphere.current.color.set(tintForWeather(preset.hemisphere.sky, sky));
         hemisphere.current.groundColor.set(tintForWeather(preset.hemisphere.ground, sky));
      }
      const colors = skyGradientColors(preset.sky, sky);
      const key = colors.join();
      if (lastSky.current !== key) {
         drawSky(texture.image, colors, starsLevel);
         // eslint-disable-next-line react-hooks/immutability -- Upload the repainted Three.js canvas texture.
         texture.needsUpdate = true;
         lastSky.current = key;
         onSkyGradient?.(colors);
      }
   });

   useEffect(() => () => texture.dispose(), [texture]);
   useLayoutEffect(() => {
      const light = sun.current;
      if (!light) return;
      shadowElapsed.current = 0;
      light.shadow.needsUpdate = shadows;
      // castShadow=false alone retains the old render target. Release it on
      // disable, resolution changes and unmount; null lets Three allocate afresh.
      return () => {
         light.shadow.dispose();
         light.shadow.map = null;
         light.shadow.mapPass = null;
      };
   }, [shadows, shadowSize]);
   const [cx, cz] = shadowCenter;
   const target = useMemo(() => {
      const object = new Object3D(); object.position.set(cx, 0, cz); return object;
   }, [cx, cz]);
   const distanceScale = Math.max(1, shadowExtent / 8);

   return (
      <>
         <primitive object={target} />
         <hemisphereLight ref={hemisphere} color={preset.hemisphere.sky} groundColor={preset.hemisphere.ground} intensity={preset.hemisphere.intensity * (settings?.ambient ?? 1) * sky.ambient} />
         <directionalLight ref={sun}
            position={[cx + preset.sun.position[0] * distanceScale, preset.sun.position[1] * distanceScale, cz + preset.sun.position[2] * distanceScale]}
            target={target}
            color={settings?.color ?? preset.sun.color}
            intensity={preset.sun.intensity * (settings?.sun ?? 1) * sky.sun}
            castShadow={shadows}
            shadow-autoUpdate={false}
            shadow-mapSize={[shadowSize, shadowSize]}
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
