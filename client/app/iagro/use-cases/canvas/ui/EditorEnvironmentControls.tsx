import { useEditorStore } from "@/iagro/use-cases/zustand/editor/editor.store";
import { DEFAULT_PATH_STONES, type Scenario } from "../data/scenarioSchema";
import { resolveAtmosphere } from "../environment/atmosphere";
import { sceneEffectLevels } from "../environment/effects/sceneEffectLevels";
import { resolveInfrared, type InfraredSettings } from "../environment/effects/infraredVision";
import { useState } from "react";
import { DAY_PROFILE_IDS, DEFAULT_CROP_GRASS_TINT_INFLUENCE, lightingProfiles, resolveLighting, type LightingProfiles, type TimeOfDay, TIME_OF_DAY_PRESETS } from "../environment/lighting/timeOfDay";
import { WIND_MODE_SETTINGS, type WindMode } from "../environment/weather/windMode";
import { WEATHER_MODES, WEATHER_SETTINGS, type WeatherMode } from "../environment/weather/weatherMode";
import { resolvePuddles } from "../scene/terrain/puddles";
import { resolveUndulation } from "../scene/terrain/terrainSurface";
import { DEFAULT_PEN_LITTER, resolveLitterZones } from "../scene/terrain/penLitter";
import TextureTuningControls, { WoodPaletteControls } from "./TextureTuningControls";
import { pathLanternPlacements } from "../scene/config/pathLanterns";
import { TEXTURE_GROUPS } from "../state/terrainTextureTuning";
import { TEXTURE_QUALITIES, TEXTURE_QUALITY_LABELS, useTerrainTextureQuality, type TextureQuality } from "../state/terrainTextureQuality";

const input = "editor-input";
export function LightingControls({ scene }: { scene: Scenario }) {
   const patch = useEditorStore((s) => s.patchScenario);
   const editing = useEditorStore((s) => s.lanternEdit);
   const set = useEditorStore((s) => s.set);
   const count = pathLanternPlacements(scene.objects, scene.lanterns).length + scene.objects.filter(object => object.object === "path-lantern").length;
   const [selectedProfileId, setProfileId] = useState<TimeOfDay>("day");
   const [hourError, setHourError] = useState(false);
   const profiles = lightingProfiles(scene.lighting);
   const profileId = DAY_PROFILE_IDS.find(id => profiles[id].hour === scene.hour % 24) ?? selectedProfileId;
   const lighting = resolveLighting(scene.hour, scene.lighting);
   const profile = profiles[profileId];
   const updateProfile = (changes: Partial<LightingProfiles[TimeOfDay]>) => {
      const next = { ...profile, ...changes };
      if (DAY_PROFILE_IDS.some(id => id !== profileId && profiles[id].hour === next.hour)) {
         setHourError(true);
         return;
      }
      setHourError(false);
      patch({ hour: next.hour, lighting: { ...lighting, profiles: { ...profiles, [profileId]: next } } });
   };
   return <section className="editor-card">
      <h3>Iluminación general</h3>
      <label className="block text-sm">Hora: {scene.hour.toFixed(1)}<input className={input} type="range" min="0" max="24" step="0.25" value={scene.hour} onChange={(e) => patch({ hour: +e.target.value })} /></label>
      <p className="editor-info">Luz actual interpolada: ambiente {lighting.ambient.toFixed(2)}× · sol {lighting.sun.toFixed(2)}× · faroles {lighting.lanternIntensity.toFixed(2)}× <span style={{ color: lighting.color }}>●</span> {lighting.color}</p>
      <label className="block text-sm">Editar perfil
         <select className={input} aria-label="Perfil de iluminación" value={profileId} onChange={event => {
            const id = event.target.value as TimeOfDay;
            setProfileId(id); setHourError(false); patch({ hour: profiles[id].hour });
         }}>{DAY_PROFILE_IDS.map(id => <option key={id} value={id}>{TIME_OF_DAY_PRESETS[id].label}</option>)}</select>
      </label>
      <label className="block text-sm">Hora del perfil
         <input className={input} aria-label="Hora del perfil" type="number" min="0" max="23.75" step="0.25" value={profile.hour} onChange={event => {
            if (event.target.value !== "" && event.target.validity.valid) updateProfile({ hour: +event.target.value });
         }} />
      </label>
      {hourError && <p role="alert" className="editor-info">Cada perfil debe tener una hora distinta.</p>}
      <p className="editor-info">Estos valores se guardan en {TIME_OF_DAY_PRESETS[profileId].label} a las {profile.hour.toFixed(2)} h. Entre perfiles se mezclan automáticamente, también durante la medianoche. Al editar se previsualiza la hora del perfil.</p>
      {(["ambient", "sun"] as const).map((key) => <label key={key} className="block text-sm">{key === "ambient" ? "Luz ambiente" : "Intensidad solar"}: {profile[key].toFixed(2)}×
         <input aria-label={key === "ambient" ? "Luz ambiente del perfil" : "Intensidad solar del perfil"} className={input} type="range" min="0" max="4" step="0.05" value={profile[key]} onChange={(e) => updateProfile({ [key]: +e.target.value })} />
      </label>)}
      <label className="block text-sm">Luz de faroles: {profile.lanternIntensity.toFixed(2)}×
         <input aria-label="Luz de todos los faroles" className={input} type="range" min="0" max="4" step="0.05" value={profile.lanternIntensity} onChange={(e) => updateProfile({ lanternIntensity: +e.target.value })} />
      </label>
      <label className="block text-sm">Tono del terreno y la vegetación: {(profile.grassHue ?? 0).toFixed(0)}°
         <input aria-label="Tono del terreno y la vegetación" className={input} type="range" min="-180" max="180" step="1" value={profile.grassHue ?? 0} onChange={event => updateProfile({ grassHue: +event.target.value })} />
      </label>
      <label className="block text-sm">Intensidad del tono en texturas del terreno: {Math.round((profile.grassHueIntensity ?? 1) * 100)}%
         <input aria-label="Intensidad del tono en texturas del terreno" className={input} type="range" min="0" max="1" step="0.01" value={profile.grassHueIntensity ?? 1} onChange={event => updateProfile({ grassHueIntensity: +event.target.value })} />
      </label>
      <label className="block text-sm">Intensidad del tono en pastos, arbustos y cultivos: {Math.round((profile.cropGrassTintInfluence ?? DEFAULT_CROP_GRASS_TINT_INFLUENCE) * 100)}%
         <input aria-label="Intensidad del tono en pastos, arbustos y cultivos" className={input} type="range" min="0" max="1" step="0.01" value={profile.cropGrassTintInfluence ?? DEFAULT_CROP_GRASS_TINT_INFLUENCE} onChange={event => updateProfile({ cropGrassTintInfluence: +event.target.value })} />
      </label>
      <div className="editor-summary-row"><span>Faroles colocados</span><strong>{count}</strong></div>
      <button className="editor-button" onClick={() => { useEditorStore.getState().clearSelection(); set({ mode: "placement", layer: "structures", catalogType: "path-lantern", navigationTool: "edit" }); }}>Ver farolas en Estructuras</button>
      <button className="editor-button" aria-pressed={editing} onClick={() => set({ lanternEdit: !editing, navigationTool: "edit", puddleEdit: false, hailPaint: "off", litterPaint: "off" })}>{editing ? "Terminar edición de faroles" : "Colocar / quitar faroles"}</button>
      <p className="editor-info">{editing ? "Haz clic en los marcadores de los postes metálicos: violeta coloca un farol; dorado lo quita. Usa Cámara para recorrer el escenario." : "Selecciona una farola en Estructuras para moverla, escalarla y ajustar su intensidad. Este control regula la luz de todas; 0 las apaga."}</p>
      <button className="editor-button" disabled={!count} onClick={() => patch({ lanterns: [], objects: scene.objects.filter(object => object.object !== "path-lantern") })}>Quitar todos los faroles</button>
      <label className="flex items-center justify-between text-sm">Color del sol<input aria-label="Color del sol" type="color" value={profile.color} onChange={(e) => updateProfile({ color: e.target.value })} /></label>
      <label className="flex gap-2 text-sm"><input type="checkbox" checked={lighting.shadows} onChange={(e) => patch({ lighting: { ...scene.lighting, ...lighting, profiles, shadows: e.target.checked } })} />Sombras</label>
   </section>;
}
function PuddleControls({ scene }: { scene: Scenario }) {
   const patch = useEditorStore((s) => s.patchScenario);
   const editing = useEditorStore((s) => s.puddleEdit);
   const set = useEditorStore((s) => s.set);
   const count = resolvePuddles(scene).length;
   return <div className="space-y-1 text-sm">
      <div className="editor-summary-row"><span>Charcos</span><strong>{count}{scene.puddles ? " (editados)" : " (automáticos)"}</strong></div>
      <button className="editor-button" aria-pressed={editing} onClick={() => set({ puddleEdit: !editing, navigationTool: "edit" })}>{editing ? "Terminar edición" : "Editar charcos"}</button>
      {editing && <p className="editor-info">Haz clic en el suelo para agregar un charco de tamaño aleatorio o sobre uno existente para quitarlo. Los automáticos evitan edificios, agua y pendientes; los manuales pueden ir en cualquier parte del terreno.</p>}
      <button className="editor-button" disabled={!count} onClick={() => patch({ puddles: [] })}>Quitar todos</button>
      <button className="editor-button" disabled={!scene.puddles} onClick={() => patch({ puddles: undefined })}>Restablecer automáticos</button>
   </div>;
}
const HAIL_BRUSHES = [
   { id: "allow", label: "Pintar donde cae (violeta)" },
   { id: "block", label: "Pintar donde no cae (rojo)" },
   { id: "erase", label: "Borrar zona" },
] as const;
function HailControls({ scene }: { scene: Scenario }) {
   const patch = useEditorStore((s) => s.patchScenario);
   const { hailPaint, hailBrush, set } = useEditorStore();
   const zones = Object.values(scene.hailZones ?? {});
   const allowed = zones.filter((zone) => zone === "allow").length, blocked = zones.length - allowed;
   return <div className="space-y-1 text-sm">
      <div className="editor-summary-row"><span>Zonas</span><strong>{allowed} violeta · {blocked} rojo</strong></div>
      {HAIL_BRUSHES.map((brush) => <button key={brush.id} className="editor-button" aria-pressed={hailPaint === brush.id} onClick={() => set({ hailPaint: hailPaint === brush.id ? "off" : brush.id, navigationTool: "edit" })}>{brush.label}</button>)}
      {hailPaint !== "off" && <>
         <label className="block">Pincel: {hailBrush * 2 + 1}×{hailBrush * 2 + 1}
            <input className={input} type="range" min="0" max="4" step="1" aria-label="Tamaño del pincel de granizo" value={hailBrush} onChange={(e) => set({ hailBrush: +e.target.value })} />
         </label>
         <p className="editor-info">Mantén el clic y arrastra sobre el suelo. Si pintas zonas violetas, el granizo cae solo en ellas; las rojas nunca reciben granizo. Sin pintar, cae en todo el suelo menos dentro del corral.</p>
      </>}
      <button className="editor-button" disabled={!zones.length} onClick={() => patch({ hailZones: undefined })}>Quitar todas las zonas</button>
   </div>;
}
export function AtmosphereControls({ scene }: { scene: Scenario }) {
   const patch = useEditorStore((s) => s.patchScenario);
   const atmosphere = resolveAtmosphere(scene.atmosphere);
   const { effects, particles } = atmosphere;
   const infrared = resolveInfrared(atmosphere);
   const setInfrared = (next: Partial<InfraredSettings>) => patch({ atmosphere: { ...atmosphere, infrared: { ...infrared, ...next } } });
   const weather = atmosphere.weather ?? "clear";
   const fog = atmosphere.fog ?? WEATHER_SETTINGS[weather].fog;
   const setEffects = (next: Partial<typeof effects>) => patch({ atmosphere: { ...atmosphere, effects: { ...effects, ...next } } });
   const setParticles = (next: Partial<typeof particles>) => patch({ atmosphere: { ...atmosphere, particles: { ...particles, ...next } } });
   const percent = (value: number) => `${Math.round(value * 100)}%`;
   return <>
      <section className="editor-card">
         <h3>Infrared vision</h3>
         <label className="block text-sm">Modo<select className={input} aria-label="Modo infrarrojo" value={infrared.mode} onChange={e => setInfrared({ mode: e.target.value as InfraredSettings["mode"] })}>
            <option value="off">off</option><option value="scanning">scanning</option><option value="result">result</option>
         </select></label>
         <label className="block text-sm">Duración del escaneo: {infrared.scanDuration.toFixed(1)} s<input className={input} aria-label="Duración del escaneo" type="range" min="0.5" max="20" step="0.5" value={infrared.scanDuration} onChange={e => setInfrared({ scanDuration: +e.target.value })} /></label>
         <label className="block text-sm">Velocidad de los puntos: {infrared.scanSpeed.toFixed(2)}×<input className={input} aria-label="Velocidad de los puntos" type="range" min="0.25" max="4" step="0.25" value={infrared.scanSpeed} onChange={e => setInfrared({ scanSpeed: +e.target.value })} /></label>
         {([
            ["sepiaColor", "Violeta del ambiente"], ["bodyColor", "Color de entidades"], ["bandColor", "Aro de escaneo"],
            ["glowColor", "Resplandor"], ["markerColor", "Puntos de detección"], ["laserColor", "Láseres"],
         ] as const).map(([key, label]) => <label key={key} className="flex items-center justify-between gap-2 text-sm">{label}<input type="color" aria-label={label} value={infrared[key]} onChange={e => setInfrared({ [key]: e.target.value })} /></label>)}
         <p className="editor-info">Scanning descubre aves y humanos progresivamente con un parpadeo hasta quedar rojos. Result conserva sus colores naturales y muestra su clasificación. Los huevos quedan excluidos. Los láseres solo se activan durante el escaneo.</p>
      </section>
      <section className="editor-card">
         <h3>Efecto visual<input type="checkbox" role="switch" className="editor-switch" aria-label="Activar shaders" checked={effects.enabled} onChange={(e) => setEffects({ enabled: e.target.checked })} /></h3>
         <label className="block text-sm">Intensidad: {percent(effects.intensity)}
            <input className={input} type="range" min="0" max="1" step="0.05" disabled={!effects.enabled} value={effects.intensity} onChange={(e) => setEffects({ intensity: +e.target.value })} />
         </label>
         <p className="editor-info">Luz solar moteada, brillo, viñeta y gradación cálida ajustados en conjunto.</p>
         <label className="block text-sm">Oclusión ambiental (AO): {(effects.aoIntensity ?? sceneEffectLevels(effects.intensity).ao.intensity).toFixed(2)}×
            <input className={input} aria-label="Intensidad de oclusión ambiental" type="range" min="0" max="3.2" step="0.01" disabled={!effects.enabled} value={effects.aoIntensity ?? sceneEffectLevels(effects.intensity).ao.intensity} onChange={e => setEffects({ aoIntensity: +e.target.value })} />
         </label>
         <p className="editor-info">0 desactiva la oclusión ambiental. Hasta ajustarla manualmente, sigue la intensidad general.</p>
         {(["grain", "smoothing"] as const).map(key => <label key={key} className="block text-sm">{key === "grain" ? "Grano fino de película" : "Suavizado de bordes"}: {percent(effects[key])}
            <input className={input} aria-label={key === "grain" ? "Grano fino de película" : "Suavizado de bordes"} type="range" min="0" max="1" step="0.01" disabled={!effects.enabled} value={effects[key]} onChange={e => setEffects({ [key]: +e.target.value })} />
         </label>)}
         <p className="editor-info">0 desactiva cada acabado; el suavizado conserva los detalles y el grano se aplica al final.</p>
      </section>
      <section className="editor-card">
         <h3>Polvo sobre el suelo</h3>
         <label className="block text-sm">Neblina suave: {percent(atmosphere.groundDust)}
            <input className={input} aria-label="Polvo sobre el suelo" type="range" min="0" max="1" step="0.01" value={atmosphere.groundDust} onChange={e => patch({ atmosphere: { ...atmosphere, groundDust: +e.target.value } })} />
         </label>
         <p className="editor-info">Capa tenue de polvo que sigue el terreno y deriva con el viento. 0 la elimina; funciona con cualquier clima.</p>
      </section>
      <section className="editor-card">
         <h3>Partículas<input type="checkbox" role="switch" className="editor-switch" aria-label="Activar partículas" checked={particles.enabled} onChange={(e) => setParticles({ enabled: e.target.checked })} /></h3>
         <label className="block text-sm">Cantidad: {percent(particles.amount)}
            <input className={input} type="range" min="0" max="1" step="0.05" disabled={!particles.enabled} value={particles.amount} onChange={(e) => setParticles({ amount: +e.target.value })} />
         </label>
         <label className="block text-sm">Viento: {percent(particles.wind)}
            <input className={input} type="range" min="0" max="1" step="0.05" disabled={!particles.enabled} value={particles.wind} onChange={(e) => setParticles({ wind: +e.target.value })} />
         </label>
         <p className="editor-info">Hojas, paja, pasto, polvo y polen con dirección, tamaño, opacidad y mezcla automáticos. El viento ajusta velocidad y fuerza de las ráfagas.</p>
      </section>
      <section className="editor-card">
         <h3>Clima del cielo</h3>
         <label className="block text-sm">Estado
            <select className={input} aria-label="Clima del cielo" value={atmosphere.weather ?? "clear"} onChange={(e) => patch({ atmosphere: { ...atmosphere, weather: e.target.value as WeatherMode } })}>
               {WEATHER_MODES.map((mode) => <option key={mode} value={mode}>{WEATHER_SETTINGS[mode].label}</option>)}
            </select>
         </label>
         {(atmosphere.weather === "drizzle" || atmosphere.weather === "rainy" || atmosphere.weather === "hailstorm") && <PuddleControls scene={scene} />}
         {(atmosphere.weather === "hail" || atmosphere.weather === "hailstorm") && <HailControls scene={scene} />}
         <p className="editor-info">Nublado atenúa el sol y desatura el cielo. Lluvioso suma lluvia; ajusta la niebla por separado.</p>
      </section>
      <section className="editor-card">
         <h3>Niebla del clima</h3>
         <label className="block text-sm">Intensidad: {percent(weather === "clear" ? 0 : fog)}
            <input className={input} type="range" min="0" max="1" step="0.01" aria-label="Intensidad de niebla" disabled={weather === "clear"} value={weather === "clear" ? 0 : fog} onChange={(e) => patch({ atmosphere: { ...atmosphere, fog: +e.target.value } })} />
         </label>
         <p className="editor-info">Controla la niebla del fondo y la bruma flotante. 0% desactiva ambas sin quitar la lluvia. En clima despejado no se aplica niebla.</p>
      </section>
      <section className="editor-card">
         <h3>Clima ventoso</h3>
         <label className="block text-sm">Modo
            <select className={input} aria-label="Modo de viento" value={atmosphere.windMode ?? "off"} onChange={(e) => patch({ atmosphere: { ...atmosphere, windMode: e.target.value as WindMode } })}>
               <option value="off">Desactivado</option>
               {(["windy", "gale"] as const).map((mode) => <option key={mode} value={mode}>{WIND_MODE_SETTINGS[mode].label}</option>)}
            </select>
         </label>
         <p className="editor-info">Se aplica por encima de todo: mueve flores, trigales, tomates, plantas, árboles y partículas por igual.</p>
      </section>
   </>;
}
export function PenLitterControls({ scene }: { scene: Scenario }) {
   const s = useEditorStore(), settings = scene.penLitter ?? DEFAULT_PEN_LITTER;
   const patch = (next: Partial<NonNullable<Scenario["penLitter"]>>) => s.patchScenario({ penLitter: { ...settings, ...next } });
   return <section className="editor-card">
      <h3>Piso del corral · paja y plumas</h3>
      {(["straw", "feathers"] as const).map(key => <label key={key} className="block text-sm">{key === "straw" ? "Paja" : "Plumas"}: {Math.round(settings[key] * 100)}%
         <input className={input} aria-label={key === "straw" ? "Cantidad de paja" : "Cantidad de plumas"} type="range" min="0" max="1" step="0.01" value={settings[key]} onChange={e => patch({ [key]: +e.target.value })} />
      </label>)}
      <div className="editor-summary-row"><span>Zonas pintadas</span><strong>{Object.values(resolveLitterZones(scene)).filter(Boolean).length}</strong></div>
      {(["paint", "erase"] as const).map(tool => <button key={tool} className="editor-button" aria-pressed={s.litterPaint === tool} onClick={() => s.set({ litterPaint: s.litterPaint === tool ? "off" : tool, navigationTool: "edit", hailPaint: "off", puddleEdit: false })}>{tool === "paint" ? "Pintar zonas de generación" : "Borrar zonas de generación"}</button>)}
      {s.litterPaint !== "off" && <>
         <label className="block text-sm">Pincel: {s.litterBrush * 2 + 1} × {s.litterBrush * 2 + 1}<input className={input} aria-label="Tamaño del pincel de paja y plumas" type="range" min="0" max="4" step="1" value={s.litterBrush} onChange={e => s.set({ litterBrush: +e.target.value })} /></label>
         <button className="editor-button" onClick={() => s.set({ litterPaint: "off" })}>Terminar pintura</button>
      </>}
      <button className="editor-button" onClick={() => patch({ zones: {} })}>Borrar todas las zonas</button>
      <button className="editor-button" onClick={() => patch({ zones: undefined })}>Pintar todo el corral</button>
      <p className="editor-info">Mantén el clic y arrastra sobre el piso. Solo se genera en las zonas pintadas de dorado. Por defecto cubre todo el corral; evita agua, huecos y estructuras.</p>
   </section>;
}

export function TerrainControls({ scene }: { scene: Scenario }) {
   const s = useEditorStore();
   const undulation = resolveUndulation(scene);
   const pathStones = scene.pathStones ?? DEFAULT_PATH_STONES;
   const patchPathStones = (next: Partial<typeof DEFAULT_PATH_STONES>) => s.patchScenario({ pathStones: { ...pathStones, ...next } });
   const quality = useTerrainTextureQuality((state) => state.quality), setQuality = useTerrainTextureQuality((state) => state.setQuality);
   return <section className="editor-card">
      <h3>Terreno base</h3>
      <label className="block text-sm">Baldosas por lado (4–40)<input className={input} type="number" min="4" max="40" value={scene.tiles} onChange={(e) => s.patchScenario({ tiles: +e.target.value })} /></label>
      <label className="block text-sm">Suelo general<select className={input} value={scene.ground} onChange={(e) => s.patchScenario({ ground: e.target.value as Scenario["ground"] })}>
         <option value="context">Distribución de la granja</option><option value="grass">Pasto</option><option value="dirt">Tierra</option><option value="stone">Piedra</option><option value="soil">Cultivo</option><option value="straw">Paja</option>
      </select></label>
      <label className="block text-sm">Relieve<select aria-label="Relieve" className={input} value={scene.relief ?? "flat"} onChange={(e) => s.patchScenario({ relief: e.target.value as Scenario["relief"] })}>
         <option value="flat">Plano</option><option value="mountains">Montañas</option><option value="ridges">Sierras</option>
      </select></label>
      <label className="block text-sm">Semilla<input className={input} type="number" min="1" max="99999" value={scene.seed ?? 1} onChange={(e) => s.patchScenario({ seed: +e.target.value })} /></label>
      <h3>Ondulación suave<input type="checkbox" role="switch" className="editor-switch" aria-label="Activar ondulación del terreno" checked={undulation.enabled} onChange={(e) => s.patchScenario({ undulation: { ...undulation, enabled: e.target.checked } })} /></h3>
      <label className="block text-sm">Graduación: {Math.round(undulation.intensity * 100)}%
         <input className={input} type="range" min="0" max="1" step="0.01" aria-label="Graduación de la ondulación" disabled={!undulation.enabled} value={undulation.intensity} onChange={(e) => s.patchScenario({ undulation: { ...undulation, intensity: +e.target.value } })} />
      </label>
      <button className="editor-button" disabled={!undulation.enabled} onClick={() => s.patchScenario({ undulation: { ...undulation, seed: (undulation.seed + 1 + Math.floor(Math.random() * 99998)) % 99999 + 1 } })}>Nueva distribución aleatoria</button>
      <p className="editor-info">Pequeñas ondulaciones en el suelo y los caminos, alrededor de su altura actual. Desactívalas para recuperar el terreno original; la playa y el agua conservan su forma.</p>
      <label className="block text-sm">Calidad de texturas (pasto)<select aria-label="Calidad de texturas" className={input} value={quality} onChange={(e) => setQuality(e.target.value as TextureQuality)}>
         {TEXTURE_QUALITIES.map((id) => <option key={id} value={id}>{TEXTURE_QUALITY_LABELS[id]}</option>)}
      </select></label>
      <WoodPaletteControls />
      {TEXTURE_GROUPS.map(group => <TextureTuningControls key={group} group={group} className={input} />)}
      <label className="block text-sm">Separación: {(scene.gap ?? 0.035).toFixed(3)}<input className={input} type="range" min="0" max="0.085" step="0.005" value={scene.gap ?? 0.035} onChange={(e) => s.patchScenario({ gap: +e.target.value })} /></label>
      <label className="block text-sm">Piedras sueltas en el suelo: {Math.round((scene.stones ?? 0) * 100)}%<input className={input} type="range" min="0" max="1" step="0.05" value={scene.stones ?? 0} onChange={(e) => s.patchScenario({ stones: +e.target.value })} /></label>
      <h3>Piedras pequeñas del camino</h3>
      <label className="block text-sm">Cantidad: {Math.round(pathStones.density * 100)}%
         <input className={input} type="range" min="0" max="1" step="0.05" aria-label="Cantidad de piedras pequeñas del camino" value={pathStones.density} onChange={(e) => patchPathStones({ density: +e.target.value })} />
      </label>
      <label className="block text-sm">Grupos de 2 o 3 piedras: {Math.round(pathStones.clusterChance * 100)}%
         <input className={input} type="range" min="0" max="1" step="0.05" aria-label="Probabilidad de grupos de piedras" value={pathStones.clusterChance} onChange={(e) => patchPathStones({ clusterChance: +e.target.value })} />
      </label>
      <label className="block text-sm">Grupos con pastito: {Math.round(pathStones.plantChance * 100)}%
         <input className={input} type="range" min="0" max="1" step="0.05" aria-label="Porcentaje de grupos de piedras con pastito" value={pathStones.plantChance} onChange={(e) => patchPathStones({ plantChance: +e.target.value })} />
      </label>
      <label className="block text-sm">Altura de base-bg: {(scene.baseBgOffset ?? 0).toFixed(2)}<input className={input} type="range" min="-5" max="2" step="0.05" value={scene.baseBgOffset ?? 0} onChange={(e) => s.patchScenario({ baseBgOffset: +e.target.value })} /></label>
      <label className="block text-sm">Grosor de base-bg: {(scene.baseBgThickness ?? 0.6).toFixed(2)}<input className={input} type="range" min="0.05" max="5" step="0.05" value={scene.baseBgThickness ?? 0.6} onChange={(e) => s.patchScenario({ baseBgThickness: +e.target.value })} /></label>
      <p className="editor-info">Estos valores afectan el terreno base. Las baldosas editadas conservan sus cambios hasta restaurarlas desde la barra inferior.</p>
   </section>;
}


