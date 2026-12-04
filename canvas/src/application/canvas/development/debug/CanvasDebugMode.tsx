import { lazy, Suspense, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Scenario } from "../../data/scenarioSchema";

import { SANDBOX_VARIANTS } from "../../scene/config/sandboxVariants";
import { DebugContext, DEBUG_EFFECTS, DEBUG_LAYERS, disableAllDebugChecks, debugGroup, debugLayer, type DebugOptions } from "./debugOptions";
import DebugMetricsBridge, { type DebugMetrics } from "./DebugMetrics";
import { VEGETATION_LABELS } from "../../shared/terrainVegetation";
import useDebugSettings from "./useDebugSettings";
import useHardwareTelemetry from "./useHardwareTelemetry";
import { recordMetricPeaks, type MetricPeaks } from "./metricPeaks";
import { capacitySeverity, fpsSeverity, ramSeverity, FRAME_BUDGET_MS } from "./metricSeverity";
import { WEATHER_MODES, WEATHER_SETTINGS } from "../../environment/weather/weatherMode";
import { publishDebugSnapshot } from "./debugTelemetry";
import "./canvas-debug.css";

import { PersistentViewportContext } from "../../core/persistentViewportContext";
import { clearSceneCache } from "../../core/persistentSceneCache";
import { clearTerrainDownloads, rebuildTerrainCache } from "../../core/prebuiltTerrain";
import { MAX_CANVAS_WIDTH } from "../../core/canvasResolution";

const CanvasViewport = lazy(() => import("../../core/CanvasViewport"));
const EditorScene = lazy(() => import("../../scene/EditorScene"));

const labels: Record<string, string> = {
   duck: "Patos", chicken: "Gallinas y gallos", farmer: "Farmer", tree: "Árboles", rock: "Piedras", flowers: "Flores",
   "round-leaf": "Cultivos de hoja redonda", "long-leaf": "Cultivos de hoja larga", house: "Casas", "nesting-box": "Nidales",
   "supply-system": "Silos y depósitos", "crop-cover": "Toldos de cultivo", "path-lantern": "Farolas / lámparas", cube: "Cubos",
   "sensor-01": "Sensores IoT 01", "sensor-02": "Sensores IoT 02", "sensor-camera": "Cámaras IoT",
   "bags-chest": "Cofres", "chicken-cage": "Jaulas", "feathers-bag": "Bolsas de plumas", rack: "Estantes", "straw-stack": "Pilas de paja", tools: "Herramientas", fan: "Ventiladores",
};
const toggleItem = <T,>(values: T[], value: T) => values.includes(value) ? values.filter(item => item !== value) : [...values, value];
function Toggle({ label, enabled, onChange, disabled = false }: { label: string; enabled: boolean; onChange: () => void; disabled?: boolean }) {
   return <label className="canvas-debug-toggle"><input type="checkbox" checked={enabled} disabled={disabled} onChange={onChange} /><span>{label}</span></label>;
}

// Keep clock ticks local: updating the time must not reconcile the scene and controls.
function SessionClock({ started }: { started: number }) {
   const [elapsedMs, setElapsedMs] = useState(0);
   useEffect(() => {
      const timer = window.setInterval(() => setElapsedMs(performance.now() - started), 250);
      return () => window.clearInterval(timer);
   }, [started]);
   return <p className="canvas-debug-elapsed">Tiempo en debugging: <output aria-label="Tiempo en debugging" aria-live="off">{[Math.floor(elapsedMs / 3600000), Math.floor(elapsedMs / 60000) % 60, Math.floor(elapsedMs / 1000) % 60].map(value => String(value).padStart(2, "0")).join(":")}</output></p>;
}

export default function CanvasDebugMode({ source, no3D = false }: { source: Scenario; no3D?: boolean }) {
   const persistent = useContext(PersistentViewportContext);
   const { options, ready, busy, status, update, load, action } = useDebugSettings();
   const [metrics, setMetrics] = useState<DebugMetrics | null>(null);
   const [peaks, setPeaks] = useState<MetricPeaks>({});
   const [session, setSession] = useState(() => ({ startedAt: Date.now(), started: performance.now() }));
   const [rendererGeneration, setRendererGeneration] = useState(0);
   const [rebuildingCache, setRebuildingCache] = useState(false);
   const [cacheStatus, setCacheStatus] = useState("");
   const sampledAt = useRef(0);
   const sampledElapsedMs = useRef(0);
   const hardware = useHardwareTelemetry(sample => setPeaks(current => recordMetricPeaks(current, null, sample)));
   const recordMetrics = (sample: DebugMetrics) => {
      sampledAt.current = Date.now();
      sampledElapsedMs.current = performance.now() - session.started;
      setMetrics(sample);
      setPeaks(current => recordMetricPeaks(current, sample));
   };
   useEffect(() => {
      if (!ready || !metrics) return;
      return publishDebugSnapshot({ sampledAt: sampledAt.current, debugStartedAt: session.startedAt, debugElapsedMs: sampledElapsedMs.current, metrics, hardware, peaks, options, scenario: source });
   }, [ready, metrics, hardware, peaks, options, source, session]);
   useEffect(() => {
      const blockEditorKeys = (event: KeyboardEvent) => {
         if (event.ctrlKey && event.altKey && event.code === "KeyC") return;
         event.stopImmediatePropagation();
      };
      window.addEventListener("keydown", blockEditorKeys, true);
      return () => window.removeEventListener("keydown", blockEditorKeys, true);
   }, []);
   const scene = source;
   const groups = useMemo(() => {
      const entries = new Map<string, { type: Scenario["objects"][number]["object"]; count: number; label: string }>();
      for (const object of source.objects) {
         const key = debugGroup(object), old = entries.get(key);
         const label = object.object === "enclosure" ? SANDBOX_VARIANTS.enclosure?.find(variant => variant.id === object.variant)?.label ?? object.variant ?? "Paredes" : labels[object.object] ?? object.object;
         entries.set(key, { type: object.object, count: (old?.count ?? 0) + 1, label });
      }
      // Procedural fence-post lamps can exist outside the authored object list.
      if (!entries.has("path-lantern")) entries.set("path-lantern", { type: "path-lantern", count: source.lanterns?.length ?? 0, label: labels["path-lantern"] });
      return [...entries.entries()];
   }, [source]);
   const patch = (value: Partial<DebugOptions>) => update(value);
   const recreateRenderer = async () => {
      await clearSceneCache();
      persistent?.recreate();
      clearTerrainDownloads();
      // A new WebGL context also releases Three's cached lighting variants.
      // Keep the current controls; reset the camera, simulation and measurement.
      setMetrics(null);
      setPeaks({});
      sampledAt.current = 0;
      sampledElapsedMs.current = 0;
      setSession({ startedAt: Date.now(), started: performance.now() });
      setRendererGeneration(value => value + 1);
   };
   const rebuildCache = async () => {
      setRebuildingCache(true);
      setCacheStatus("Generando caché…");
      try {
         await rebuildTerrainCache();
         await recreateRenderer();
         setCacheStatus("Caché del terreno rehecha.");
      } catch { setCacheStatus("No se pudo rehacer la caché. Revisa el servidor local."); }
      finally { setRebuildingCache(false); }
   };
   const number = (value?: number) => value === undefined ? "—" : Math.round(value).toLocaleString("es-AR");
   const measured = (value: number | null | undefined, suffix: string, decimals = 1) => typeof value === "number" && Number.isFinite(value) ? `${value.toFixed(decimals)} ${suffix}` : "N/D";
   const peak = (key: string, suffix = "", decimals = 0) => <dd className="canvas-debug-peak" data-peak={key} title="Máximo registrado desde el último reinicio">
      {peaks[key] === undefined ? "—" : suffix ? measured(peaks[key], suffix, decimals) : decimals ? peaks[key].toFixed(decimals) : number(peaks[key])}
   </dd>;
   return <div className="canvas-debug-mode" role="region" aria-label="Debugging del canvas">
      <div className="canvas-debug-workspace">
         <main className="canvas-debug-viewport">
            {no3D && <div className="canvas-ui-only">3D desactivado · Actívalo desde Escena para medir el renderizado.</div>}
            {ready && !no3D && <Suspense fallback={null}><DebugContext.Provider value={options}>
               <CanvasViewport key={rendererGeneration} loadingScene={scene} debugDpr={options.dpr}>
                  <DebugMetricsBridge onSample={recordMetrics} />
                  <EditorScene key="farm-scene" scene={scene} />
               </CanvasViewport>
            </DebugContext.Provider></Suspense>}
            <section className="canvas-debug-metrics" aria-label="Monitoreo en vivo">
               <div className="canvas-debug-fps" aria-label="FPS del canvas">
                  <span>FPS</span><strong data-severity={fpsSeverity(metrics?.fps)}>{number(metrics?.fps)}</strong>
               </div>
               <strong>Monitoreo en vivo</strong>
               <SessionClock started={session.started} />
               <div className="canvas-debug-peak-controls">
                  <button onClick={() => setPeaks(recordMetricPeaks({}, metrics, hardware))}>Reiniciar máximos</button>
                  <span>Actual <span>Máx.</span></span>
               </div>
               <div className="canvas-debug-hardware">
                  <strong>Carga y memoria</strong>
                  <dl>
                     <div className="canvas-debug-emphasis" title="Heap JavaScript aproximado de la página. Incluye la interfaz y recursos compartidos; no aísla la RAM del canvas ni incluye la VRAM."><dt>RAM JS página · aprox.</dt><dd data-severity={ramSeverity(metrics?.heapMiB == null ? null : metrics.heapMiB * 1024 ** 2)} title={`Límite del heap JS: ${measured(metrics?.heapLimitMiB, "MiB", 0)}`}>{measured(metrics?.heapMiB, "MiB")}</dd>{peak("heapMiB", "MiB", 1)}</div>
                  </dl>
                  {hardware?.available && hardware.gpus.length ? hardware.gpus.map(gpu => <div key={gpu.index}>
                     <small className="canvas-debug-gpu-name">GPU {gpu.index} · {gpu.name}</small>
                     <small>Estado: {gpu.performanceState ?? "N/D"} · GPU: {measured(gpu.graphicsClockMHz, "MHz", 0)} · VRAM: {measured(gpu.memoryClockMHz, "MHz", 0)} · {measured(gpu.powerWatts, "W")}</small>
                     <dl>
                        <div className="canvas-debug-emphasis"><dt>Carga GPU · equipo</dt><dd data-severity={capacitySeverity(gpu.utilizationPercent, 100)}>{measured(gpu.utilizationPercent, "%", 0)}</dd>{peak(`gpu:${gpu.index}:utilizationPercent`, "%")}</div>
                        <div className="canvas-debug-emphasis"><dt>VRAM GPU · equipo</dt><dd data-severity={capacitySeverity(gpu.memoryUsedMiB, gpu.memoryTotalMiB)}><span>{measured(gpu.memoryUsedMiB, "MiB", 0)}</span><span className="canvas-debug-capacity">/ {measured(gpu.memoryTotalMiB, "MiB", 0)}</span></dd>{peak(`gpu:${gpu.index}:memoryUsedMiB`, "MiB")}</div>
                        <div className="canvas-debug-emphasis"><dt>Temperatura GPU</dt><dd data-severity={capacitySeverity(gpu.temperatureC, gpu.temperatureLimitC)} title={`Límite térmico NVIDIA: ${measured(gpu.temperatureLimitC, "°C", 0)}`}>{measured(gpu.temperatureC, "°C", 0)}</dd>{peak(`gpu:${gpu.index}:temperatureC`, "°C")}</div>
                     </dl>
                  </div>) : <dl><div className="canvas-debug-emphasis"><dt>Carga GPU · equipo</dt><dd>N/D</dd>{peak("gpu:0:utilizationPercent", "%")}</div><div className="canvas-debug-emphasis"><dt>VRAM GPU · equipo</dt><dd>N/D</dd>{peak("gpu:0:memoryUsedMiB", "MiB")}</div><div className="canvas-debug-emphasis"><dt>Temperatura GPU</dt><dd>N/D</dd>{peak("gpu:0:temperatureC", "°C")}</div></dl>}
                  <dl>
                     <div title="Tiempo del hilo principal entre el primer callback del canvas y la última pasada de render. Incluye envío de comandos y esperas del driver; no es el uso total del procesador."><dt>CPU canvas · frame</dt><dd data-severity={capacitySeverity(metrics?.cpuMs, FRAME_BUDGET_MS)}>{measured(metrics?.cpuMs, "ms")}</dd>{peak("cpuMs", "ms", 1)}</div>
                     <div title="Tiempo GPU de todas las pasadas del canvas, medido de forma asíncrona cuando el navegador lo admite."><dt>GPU canvas · frame</dt><dd data-severity={capacitySeverity(metrics?.gpuTimingSupported ? metrics.gpuMs : null, FRAME_BUDGET_MS)}>{metrics?.gpuTimingSupported ? measured(metrics.gpuMs, "ms") : "N/D"}</dd>{peak("gpuMs", "ms", 1)}</div>
                     <div title="Suma de buffers únicos de geometría e instancias referenciados por la escena. Es un mínimo de RAM: excluye imágenes, objetos JS y buffers internos del renderer."><dt>RAM buffers canvas · mín.</dt><dd>{measured(metrics?.sceneBuffersMiB, "MiB", 2)}</dd>{peak("sceneBuffersMiB", "MiB", 2)}</div>
                  </dl>
                  <small>CPU/GPU del canvas: ms por cuadro, no % del hardware. El uso GPU puede subir al bajar sus frecuencias en ahorro de energía, aunque la escena no cambie. RAM JS compartida con la página. Carga, VRAM y temperatura pertenecen al equipo del servidor e incluyen otras aplicaciones; requieren sensores NVIDIA. N/D = medición no disponible.</small>
               </div>
               <dl>
                  <div><dt>DPR real</dt><dd>{metrics?.dpr.toFixed(2) ?? "—"}</dd>{peak("dpr", "", 2)}</div>
                  <div><dt>Triángulos en escena</dt><dd>{number(metrics?.sceneTriangles)}</dd>{peak("sceneTriangles")}</div>
                  <div><dt>Triángulos / cuadro¹</dt><dd>{number(metrics?.triangles)}</dd>{peak("triangles")}</div>
                  <div><dt>Draw calls / cuadro¹</dt><dd>{number(metrics?.calls)}</dd>{peak("calls")}</div>
                  <div><dt>Texturas en memoria²</dt><dd>{number(metrics?.textures)}</dd>{peak("textures")}</div>
                  <div><dt>Geometrías en memoria</dt><dd>{number(metrics?.geometries)}</dd>{peak("geometries")}</div>
                  <div><dt>Cuadro p95</dt><dd data-severity={capacitySeverity(metrics?.p95, FRAME_BUDGET_MS)}>{metrics ? `${metrics.p95.toFixed(1)} ms` : "—"}</dd>{peak("p95", "ms", 1)}</div>
                  <div><dt>Tirones &gt; 50 ms</dt><dd>{number(metrics?.stalls)}</dd>{peak("stalls")}</div>
               </dl>
               <div className="canvas-debug-alert-legend" aria-label="Escala de alertas">
                  <span data-severity="normal">Verde ≤50%</span><span data-severity="warning">Amarillo &gt;50%</span><span data-severity="high">Naranja ≥70%</span><span data-severity="critical">Rojo ≥85%</span>
               </div>
               <small>Según capacidad conocida. CPU/GPU y p95: presupuesto de 16,7 ms (60 FPS). Gris: sin límite conocido. FPS: verde &gt;40, amarillo ≤40 y rojo ≤25. RAM: verde &lt;350 MB, amarillo ≥350 MB y rojo ≥500 MB.</small>
               <small>¹ Total renderizado con pasadas y sombras; puede repetir geometría.<br />² Cantidad de texturas, no MB. Ocultar objetos no libera necesariamente sus recursos compartidos.</small>
            </section>
         </main>
         <aside className="canvas-debug-menu" aria-label="Controles de debugging">
            <p role="status">{status}</p>
            {!ready && <button onClick={() => void load()}>Reintentar carga</button>}
            <fieldset disabled={!ready || busy} className="canvas-debug-controls">
            <div className="canvas-debug-actions">
               <button onClick={() => void action("restore")}>Restaurar original</button>
               <button onClick={() => void action("defaults")}>Guardar como default</button>
               <button onClick={() => update(disableAllDebugChecks(options, groups.map(([id]) => id)))}>Desactivar todos los checks</button>
               <button onClick={recreateRenderer}>Recrear canvas y liberar caché</button>
            </div>
            <p>Los cambios se guardan automáticamente. Restaurar original recupera el default guardado; guardar como default reemplaza ese punto de restauración.</p>
            <p>Para comparar sin recursos de pruebas anteriores, desmarca los efectos y pulsa «Recrear canvas y liberar caché». Conserva los checks y reinicia la cámara, las animaciones y las métricas. Después activa un efecto por vez.</p>
            <section><h2>Carga</h2>
               <Toggle label="Mostrar interfaz de carga" enabled={!options.hideLoadingInterface} onChange={() => patch({ hideLoadingInterface: !options.hideLoadingInterface })} />
               <Toggle label="Usar caché precalculada" enabled={!options.disablePrebuiltCache} onChange={() => patch({ disablePrebuiltCache: !options.disablePrebuiltCache })} />
               <button type="button" disabled={rebuildingCache} onClick={() => void rebuildCache()}>Rehacer caché del terreno</button>
               {cacheStatus && <p role="status">{cacheStatus}</p>}
            </section>
            <section><h2>Renderizado</h2>
               <label>Resolución del canvas · {Math.round(options.dpr * 100)} % (DPR {options.dpr.toFixed(2)})<input aria-label="Resolución del canvas" aria-describedby="canvas-resolution-help" type="range" min="0.5" max="2" step="0.25" value={options.dpr} onChange={event => patch({ dpr: +event.target.value })} /></label>
               <p id="canvas-resolution-help">Calidad máxima: 50 % reduce la resolución; 100 % usa un píxel por píxel de pantalla CSS; 200 % duplica el ancho y el alto. El canvas ajusta la escala automáticamente para no superar {MAX_CANVAS_WIDTH} px de ancho, incluso al cambiar la ventana o el zoom. Se conserva al salir.</p>
               <label>Texturas del terreno<select value={options.textureQuality} onChange={event => patch({ textureQuality: event.target.value as DebugOptions["textureQuality"] })}><option value="original">Calidad original</option><option value="low">Baja</option><option value="full">Completa</option></select></label>
               <label>Resolución de sombras<select value={options.shadowSize} onChange={event => patch({ shadowSize: +event.target.value })}>{[512, 1024, 2048, 4096].map(size => <option key={size} value={size}>{size} × {size}</option>)}</select></label>
               <label>MSAA del posprocesado<select value={options.multisampling} onChange={event => patch({ multisampling: +event.target.value })}>{[0, 2, 4, 8].map(size => <option key={size} value={size}>{size === 0 ? "Desactivado" : `${size} muestras`}</option>)}</select></label>
            </section>
            <section><h2>Clima</h2>
               <label>Clima del cielo<select value={options.weather} onChange={event => patch({ weather: event.target.value as DebugOptions["weather"] })}>
                  <option value="original">Clima original del escenario</option>
                  {WEATHER_MODES.map(mode => <option key={mode} value={mode}>{WEATHER_SETTINGS[mode].label}</option>)}
               </select></label>
               <p>Aplica el clima elegido y lo conserva al salir de debugging. Los checks de efectos permiten apagar por separado la lluvia, el granizo, la iluminación y la niebla.</p>
            </section>
            <section><h2>Terreno y decoración</h2>
               <Toggle label="Suelo decorado y texturas" enabled={!options.plainGround} onChange={() => patch({ plainGround: !options.plainGround })} />
               <Toggle label="Agua y decoración acuática" enabled={!options.dryWater} onChange={() => patch({ dryWater: !options.dryWater })} />
               <Toggle label="Piedras y pastos de borde / costa" enabled={!options.hideBorders} onChange={() => patch({ hideBorders: !options.hideBorders })} />
               <p>Sin decoración, el suelo se reemplaza por verde sólido. Sin agua, sus celdas se reemplazan por suelo firme.</p>
            </section>
            <section><h2>Capas y grupos de objetos</h2>
               {Object.entries(DEBUG_LAYERS).map(([layer, label]) => {
                  const key = layer as keyof typeof DEBUG_LAYERS, hidden = options.hiddenLayers.includes(key);
                  return <details key={key} open><summary>{label}</summary>
                     <Toggle label={`Mostrar ${label.toLocaleLowerCase()}`} enabled={!hidden} onChange={() => patch({ hiddenLayers: toggleItem(options.hiddenLayers, key) })} />
                     {groups.filter(([, group]) => debugLayer(group.type) === key).map(([id, group]) => <Toggle key={id} label={`${group.label} (${group.count})`} enabled={!hidden && !options.hiddenGroups.includes(id)} disabled={hidden} onChange={() => patch({ hiddenGroups: toggleItem(options.hiddenGroups, id) })} />)}
                  </details>;
               })}
               <details><summary>Grupos generados por el terreno</summary>
                  {Object.entries(VEGETATION_LABELS).map(([type, label]) => <Toggle key={type} label={label} enabled={!options.hiddenLayers.includes("environment") && !options.hiddenGroups.includes(`terrain:${type}`)} disabled={options.hiddenLayers.includes("environment") || options.plainGround} onChange={() => patch({ hiddenGroups: toggleItem(options.hiddenGroups, `terrain:${type}`) })} />)}
                  <Toggle label="Plantas acuáticas y de costa" enabled={!options.dryWater && !options.hiddenLayers.includes("environment") && !options.hiddenGroups.includes("river-plants")} disabled={options.dryWater || options.hiddenLayers.includes("environment")} onChange={() => patch({ hiddenGroups: toggleItem(options.hiddenGroups, "river-plants") })} />
                  <Toggle label="Paja y plumas del suelo" enabled={!options.plainGround && !options.hiddenLayers.includes("environment") && !options.hiddenGroups.includes("pen-litter")} disabled={options.plainGround || options.hiddenLayers.includes("environment")} onChange={() => patch({ hiddenGroups: toggleItem(options.hiddenGroups, "pen-litter") })} />
                  <Toggle label="Fauna acuática" enabled={!options.dryWater && !options.hiddenLayers.includes("entities") && !options.hiddenGroups.includes("aquatic-wildlife")} disabled={options.dryWater || options.hiddenLayers.includes("entities")} onChange={() => patch({ hiddenGroups: toggleItem(options.hiddenGroups, "aquatic-wildlife") })} />
               </details>
            </section>
            <section><h2>Efectos independientes</h2><p>Activado respeta el ajuste original; no fuerza efectos que el escenario tenía apagados.</p>
               {Object.entries(DEBUG_EFFECTS).map(([key, label]) => <Toggle key={key} label={label} enabled={!options.disabledEffects.includes(key as keyof typeof DEBUG_EFFECTS)} onChange={() => patch({ disabledEffects: toggleItem(options.disabledEffects, key as keyof typeof DEBUG_EFFECTS) })} />)}
            </section>
            </fieldset>
         </aside>
      </div>
   </div>;
}
