import { useRecordAction } from "@/application/app/main/data/useActionHistory";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Video, Camera, Circle, Crosshair, MoveUp, MoveDown, MoveLeft, MoveRight, Plus, Minus, ScanEye } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { useEditorStore } from "@/zustand/editor/editor.store";
import FarmDashboard from "@/application/app/main/FarmDashboard";
import CameraThumbnail, { useCameraThumbnailLighting, type CameraLighting } from "@/application/app/main/ui/CameraThumbnail";
import { dashboard, type DashboardScenario, type DeviceKind } from "@/application/app/main/config/dashboard";
import { airScenarioClimate, dashboardSnapshot, farmDeviceId, formatSampleTime, type DashboardTelemetry, type FarmDevice, type ForecastPeriod } from "@/application/app/main/data/dashboardSnapshot";
import { useFarmControls, ventilationReadings } from "@/application/app/main/data/farmControls";
import { useSensorSample } from "@/application/app/main/data/sensorSampling";
import { defaultCameraView, useFarmCameraCapture } from "../core/canvasCapture";
import type { ControlProfile } from "../data/scenarioControls";
import { elapsedStoryMinutes, stageBoundary, stageClockMinute, stageControls, stageStartMinutes, type Stage } from "../data/stageSchema";
import { weatherSettings } from "../environment/weather/weatherMode";
import { ventilationAnimation } from "../scene/simulation/stageRuntime";
import { corralLayouts, insideCorral } from "../scene/assemblies/corralLayout";
import { useScenarioControls } from "../state/scenarioControlsStore";
import { useStages } from "../state/stagesStore";
import SensorIllustration from "./SensorIllustration";
import { DeviceStatusBar } from "./DevicePreview";
import { WeatherCardVisual } from "./EnvironmentWeatherCard";
import "./sensor-introduction.css";

const illustrationKind = { system: "internet", supplies: "supplies", storm: "weather", "air-quality": "air", entities: "camera" };
const { preview } = dashboard.simulation;
const typeByObject: Partial<Record<string, DeviceKind>> = { "sensor-01": "air", "sensor-02": "weather", "sensor-camera": "camera" };
const cameraThumbnails: Readonly<Record<string, string>> = {
   "pen-camera-1": "corral-01",
   "pen-camera-2": "corral-02",
   "pen-camera-3": "exterior-01",
   "pen-camera-4": "exterior-02",
};

function CameraImage({ id }: { id: string }) {
   const target = useRef<HTMLCanvasElement>(null);
   useEffect(() => {
      const canvas = target.current;
      if (!canvas) return;
      useFarmCameraCapture.setState({ request: { id, canvas } });
      return () => {
         if (useFarmCameraCapture.getState().request?.canvas === canvas) useFarmCameraCapture.setState({ request: null });
      };
   }, [id]);
   return <canvas ref={target} width={384} height={216} aria-label="Vista 3D desde la cámara" />;
}

function CameraMonitor({ devices, selected, previewOnly, visible, thermal, lighting, onScan, aimAtFarmer }: {
   aimAtFarmer: boolean;
   devices: FarmDevice[]; selected?: string; previewOnly: boolean; visible: boolean; thermal: DashboardTelemetry["thermal"];
   lighting: CameraLighting;
   onScan?: () => void;
}) {
   const cameras = devices.filter(device => device.kind === "camera");
   const feedId = useId();
   const extraCamerasId = useId();
   const [choice, setChoice] = useState(selected);
   const [showAll, setShowAll] = useState(false);
   const [, ...otherCorrals] = dashboard.corrals;
   const mode = useFarmControls(state => state.cameraMode) ?? thermal;
   const setInfrared = useFarmControls(state => state.setInfrared);
   const thumbnailLight = useCameraThumbnailLighting(lighting);
   const onlineCameras = cameras.filter(device => !device.offline);
   const firstOnline = onlineCameras[0];
   const lastOnline = onlineCameras[onlineCameras.length - 1];
   const camera = cameras.find(device => device.id === choice) ?? firstOnline ?? cameras[0];
   const sceneId = camera?.sceneId;
   const view = useFarmCameraCapture(state => (sceneId ? state.views[sceneId] : undefined) ?? defaultCameraView);
   const record = useRecordAction();
   const updateView = useFarmCameraCapture(state => state.adjust);
   function recordCamera(device: FarmDevice, infrared = mode !== "off") {
      record("camera", `Uso de cámara «${device.name}»`, !infrared ? "Se utilizó la vista óptica." : "Se utilizó la vista infrarroja.", { group: `${feedId}:${device.id}`, area: device.area });
   }
   function adjust(patch: Partial<typeof view>) {
      if (!camera || !Object.entries(patch).some(([key, value]) => view[key as keyof typeof view] !== value)) return;
      updateView(camera.sceneId, patch);
      recordCamera(camera);
   }
   const aimLabel = aimAtFarmer ? "Apuntar al granjero" : "Apuntar al ave detectada";
   if (!camera) return <p className="farm-empty">La escena no tiene cámaras instaladas.</p>;
   const status = mode === "scanning" ? "Escaneo en curso" : mode === "result" ? "Vista infrarroja" : "Vista óptica";
   return <section className="farm-camera-panel" aria-label="Cámaras de la granja" data-offline={camera.offline}>
      <div className="farm-camera-picker" data-tour-target="camera-picker" role="group" aria-label="Seleccionar cámara" style={thumbnailLight}>
         {onlineCameras.map(device => {
            const thumbnail = cameraThumbnails[device.sceneId];
            const tourTarget = [device === firstOnline ? "camera-first" : "", device === lastOnline ? "camera-last" : ""].filter(Boolean).join(" ") || undefined;
            return <button key={device.id} type="button" aria-pressed={camera.id === device.id}
               data-tour-target={tourTarget} data-tour-click={tourTarget ? "true" : undefined}
               aria-controls={feedId} onClick={() => { if (camera.id !== device.id) recordCamera(device); setChoice(device.id); }}>
               {thumbnail ? <CameraThumbnail name={thumbnail} /> : <Video size={20} aria-hidden="true" />}
               <span className="farm-camera-name">{device.name}</span>
            </button>;
         })}
      </div>
      {otherCorrals.length > 0 && <>
         <div id={extraCamerasId} hidden={!showAll}>
            {showAll && <div className="farm-camera-picker farm-camera-extra" role="group" aria-label="Cámaras desactivadas">
               {otherCorrals.map(corral => <button key={corral.id} type="button" disabled>
                  <span className="farm-camera-thumbnail" aria-hidden="true">
                     <img src={`${import.meta.env.BASE_URL}illustrations/${corral.image}`} alt="" width={384} height={216} />
                  </span>
                  <span className="farm-camera-name">{corral.name} 01</span>
               </button>)}
            </div>}
         </div>
         <button type="button" className="farm-camera-show-all" data-tour-target="camera-expand" data-tour-click="true" aria-expanded={showAll}
            aria-controls={extraCamerasId} onClick={() => setShowAll(previous => !previous)}>
            {showAll ? "Cerrar" : "Ver todas"}
         </button>
      </>}
      <div id={feedId} className="farm-camera-screen" data-tour-target="camera-feed">
         {!camera.offline && !previewOnly && visible && <CameraImage key={camera.id} id={camera.sceneId} />}
         <div className="farm-camera-placeholder"><Video size={24} aria-hidden="true" /><span>{camera.offline ? "Cámara sin conexión" : previewOnly ? "Disponible en el recorrido con 3D activo" : "Esperando imagen de la cámara"}</span></div>
      </div>
      <div className="farm-camera-caption"><span>{camera.name}</span><span role="status">{camera.offline ? "Sin conexión" : status}</span></div>
      {!camera.offline && <>
      <div className="farm-camera-controls" role="group" aria-label="Controles de cámara">
         <button type="button" data-tour-target="camera-auto" data-tour-click="true" aria-label="Movimiento automático" aria-pressed={view.automatic} title="Movimiento automático" onClick={() => adjust({ automatic: !view.automatic })}><ScanEye size={16} /></button>
         {([{ label: "Izquierda", icon: MoveLeft, patch: { pan: view.pan + .12 } }, { label: "Arriba", icon: MoveUp, patch: { tilt: Math.min(.8, view.tilt + .1) } }, { label: "Abajo", icon: MoveDown, patch: { tilt: Math.max(-.8, view.tilt - .1) } }, { label: "Derecha", icon: MoveRight, patch: { pan: view.pan - .12 } }] as const).map(({ label, icon: Icon, patch }) => <button key={label} type="button" aria-label={label} title={label} disabled={view.automatic} onClick={() => adjust(patch)}><Icon size={16} /></button>)}
         <button type="button" data-tour-target="camera-aim" data-tour-click="true" aria-label={aimLabel} title={aimLabel} disabled={view.automatic} onClick={() => adjust({ aim: view.aim + 1, aimAtFarmer, pan: 0, tilt: 0 })}><Crosshair size={16} /></button>
         <button type="button" data-tour-target="camera-zoom-in" data-tour-click="true" aria-label="Acercar" title="Acercar" disabled={view.automatic} onClick={() => adjust({ zoom: Math.min(4, view.zoom + .5) })}><Plus size={16} /></button>
         <button type="button" aria-label="Alejar" title="Alejar" disabled={view.automatic} onClick={() => adjust({ zoom: Math.max(1, view.zoom - .5) })}><Minus size={16} /></button>
         <button type="button" aria-label="Sacar fotografía" title="Sacar fotografía"><Camera size={16} /></button>
         <button type="button" aria-label="Grabar" title="Grabar"><Circle size={14} /></button>
      </div>
      <label className="farm-setting farm-control-switch">
         <span>Modo infrarrojo</span>
         <input data-tour-target="camera-infrared" data-tour-click="true" type="checkbox" role="switch" checked={mode !== "off"} disabled={!onScan} onChange={event => { setInfrared(event.currentTarget.checked); recordCamera(camera, event.currentTarget.checked); }} />
         <span className="farm-switch-track" aria-hidden="true" />
      </label>
      <button type="button" className="farm-button farm-button-primary" data-tour-target="camera-scan" data-tour-click="true" disabled={!onScan || mode === "scanning"} onClick={() => { if (onScan) { onScan(); record("scan", "Uso del escáner", `Se inició un escaneo infrarrojo desde ${camera.name}.`, { area: camera.area }); } }}>Escanear entidades</button>
      </>}
   </section>;
}

function usePreviewTime(enabled: boolean, scope: string) {
   const [clock, setClock] = useState({ scope, elapsed: 0 });
   useEffect(() => {
      if (!enabled) return;
      const start = performance.now();
      const timer = window.setInterval(() => setClock({ scope, elapsed: (performance.now() - start) / 1000 }), preview.tickMs);
      return () => window.clearInterval(timer);
   }, [enabled, scope]);
   return enabled && clock.scope === scope ? clock.elapsed : 0;
}

function previewLevel(elapsed: number, startsAt: number) {
   return Math.round(Math.max(0, Math.min(1, (elapsed - startsAt) / preview.refillSeconds)) * 100);
}

function stormForecast(stages: Stage[], starts: number[], clockMinute: number, base: ControlProfile): ForecastPeriod[] {
   const firstMinute = (Math.floor(clockMinute / 30) + 1) * 30;
   // Use the stage outlook for each half hour, skipping brief weather transitions.
   return [0, 30, 60].map(offset => {
      const minute = firstMinute + offset;
      const index = starts.filter(start => start <= minute).length - 1;
      const condition = stageControls(base, stages[index]).weather;
      const { temperature, rainChance } = dashboard.simulation.weather[condition];
      return { minute, condition, temperature, rainChance };
   });
}

interface BridgeProps {
   scenario: DashboardScenario;
   step: string;
   previewOnly?: boolean;
   deviceFrame?: boolean;
   useStoryTimeline?: boolean;
   visible: boolean;
   cameraLighting?: CameraLighting;
   onAdvance?: () => void;
}

export default function FarmDashboardBridge({ scenario, step, deviceFrame = false, previewOnly = false, useStoryTimeline = false, visible, cameraLighting, onAdvance }: BridgeProps) {
   const sample = useSensorSample();
   const ventilationOverride = useFarmControls(state => state.ventilation);
   const manualVentilation = ventilationOverride === true;
   const cooling = scenario === "air-quality" && step === "respond" && (manualVentilation || ventilationOverride === "automatic");
   const coolingSeconds = useFarmControls(state => cooling ? state.coolingSeconds : 0);
   useEffect(() => {
      if (!cooling) return;
      const start = performance.now();
      const duration = dashboard.simulation.air.coolingSeconds;
      const timer = window.setInterval(() => {
         const seconds = Math.min(duration, (performance.now() - start) / 1000);
         useFarmControls.setState({ coolingSeconds: seconds });
         if (seconds >= duration) window.clearInterval(timer);
      }, 200);
      return () => {
         window.clearInterval(timer);
         useFarmControls.setState({ coolingSeconds: 0 });
      };
   }, [cooling]);
   const thresholds = useFarmControls(state => state.thresholds);
   useLayoutEffect(() => {
      if (scenario === "entities" && step !== "respond") {
         const controls = useFarmControls.getState();
         // A manual scan can start on the previous step and advance the story itself.
         if (step !== "understand" || controls.cameraMode !== "scanning") controls.setInfrared(false);
         useFarmCameraCapture.setState({ views: {} });
      }
   }, [scenario, step]);
   const scene = useEditorStore(state => state.db.scenarios.find(entry => entry.id === "main-3"));
   const deviceNames = useFarmControls(state => state.deviceNames);
   const installedDevices = useMemo(() => {
      if (!scene) return [];
      const corrals = corralLayouts(scene, scene.objects);
      const cameraCounts = { Corral: 0, Exterior: 0 };
      const installed = scene.objects.flatMap<FarmDevice>(object => {
         const kind = object.object === "supply-system" && (object.variant === "water" || object.variant === "corn")
            ? object.variant : typeByObject[object.object];
         if (!kind) return [];
         if (kind === "camera") {
            const area = insideCorral(object.position[0], object.position[2], corrals) ? "Corral" : "Exterior";
            const label = area === "Corral" ? dashboard.corrals[0].name : area;
            return [{ id: farmDeviceId(object.id), sceneId: object.id, kind, area: label, name: `${label} ${String(++cameraCounts[area]).padStart(2, "0")}` }];
         }
         return [{ id: farmDeviceId(object.id), sceneId: object.id, kind, name: dashboard.devices.types[kind].name }];
      });
      const offlineCamera = "demo-offline-camera";
      const cameraNumber = cameraCounts.Corral + cameraCounts.Exterior + 1;
      installed.push({ id: farmDeviceId(offlineCamera), sceneId: offlineCamera, kind: "camera", name: `Cámara ${String(cameraNumber).padStart(2, "0")}`, offline: true });
      const fan = scene.objects.find(object => object.object === "enclosure" && object.variant === "wall-fan");
      if (fan) installed.push({ id: farmDeviceId(fan.id), sceneId: fan.id, kind: "ventilation", name: dashboard.devices.types.ventilation.name });
      const windows = [...new Set(corrals.flatMap(corral => corral.windows ?? []))];
      windows.forEach((id, index) => {
         installed.push({ id: farmDeviceId(`window:${id}`), sceneId: id, kind: "window", name: `${dashboard.devices.types.window.name} ${String(index + 1).padStart(2, "0")}` });
      });
      return installed;
   }, [scene]);
   const devices = useMemo(() => installedDevices.map(device => {
      const name = deviceNames[device.id];
      return name ? { ...device, name } : device;
   }), [deviceNames, installedDevices]);
   const stages = useStages(state => state.database.scenarios[scenario]);
   const index = stages.findIndex(entry => entry.id === step);
   const stage = stages[index];
   const live = useStages(useShallow(state => {
      const active = (!previewOnly || useStoryTimeline) && state.active.scenario === scenario && state.active.stage === step;
      const elapsed = active ? state.elapsed : 0;
      return {
         elapsed: previewOnly ? Math.floor(elapsed * 5) / 5 : stageBoundary(stage, elapsed),
         clockElapsed: elapsedStoryMinutes(elapsed),
         supply: active && !previewOnly && scenario === "supplies" ? state.supplyLevels : null,
         carried: active && scenario === "entities" && state.entityCarried,
         rescued: active && scenario === "entities" && state.entityRescueComplete,
      };
   }));
   const base = useScenarioControls(state => state.database.profiles[scenario]);
   const standalonePreview = previewOnly && !useStoryTimeline;
   const previewElapsed = usePreviewTime(standalonePreview, `${scenario}:${step}`);
   const elapsed = standalonePreview ? previewElapsed : live.elapsed;
   const profile = stageControls(base, stage, elapsed);
   const fallbackHour = scene?.hour ?? dashboard.initial.clockMinute / 60;
   const starts = useMemo(() => stageStartMinutes(base, stages, fallbackHour), [base, stages, fallbackHour]);
   const clockMinute = stageClockMinute(starts, index, standalonePreview ? elapsedStoryMinutes(elapsed) : live.clockElapsed, base.hour ?? fallbackHour);
   const weatherHour = (clockMinute % 1440) / 60;
   const forecast = scenario === "storm" ? stormForecast(stages, starts, clockMinute, base) : undefined;
   const rule = stage?.ventilation;
   const { ammonia, threshold, automaticRunning } = ventilationReadings(scenario === "air-quality", rule, coolingSeconds);
   const carried = live.carried;
   useEffect(() => {
      if (carried) useFarmControls.getState().setInfrared(false);
   }, [carried]);
   const rescued = live.rescued || stage?.entityRoutine === "sleep"
      || (previewOnly && stage?.entityRoutine === "rescue" && elapsed >= preview.rescueCompleteAt);
   const supply = live.supply ?? (previewOnly && stage?.supplyRoutine === "refill"
      ? { corn: previewLevel(elapsed, preview.cornRefillAt), water: previewLevel(elapsed, preview.waterRefillAt) }
      : { corn: stage?.supplyRoutine === "water" ? 100 : 0, water: 0 });
   const telemetry: DashboardTelemetry = {
      sample, clockMinute,
      airClimate: scenario === "air-quality" ? airScenarioClimate(step, coolingSeconds) : undefined,
      weather: profile.weather, wind: profile.windMode, thermal: carried || rescued ? "off" : profile.infrared,
      carried, rescued, supply, deviceCount: devices.filter(device => !device.offline).length,
      ventilation: ventilationOverride !== null ? {
         ammonia,
         threshold,
         mode: ventilationOverride === "automatic" ? (automaticRunning ? "automatic" : "idle") : manualVentilation ? "manual" : "off",
      } : rule ? {
         ammonia: rule.ammoniaPpm, threshold: rule.activationPpm,
         mode: elapsed < rule.automaticAfterSeconds ? "manual"
            : ventilationAnimation(stage!, elapsed) === "high" ? "automatic" : "idle",
      } : undefined,
   };
   const snapshot = dashboardSnapshot(scenario, step, telemetry, thresholds);
   const weatherSnapshot = dashboardSnapshot("storm", step, telemetry);
   const weatherVisual = {
      hour: weatherHour, weather: profile.weather,
      temperature: weatherSnapshot.readings.find(reading => reading.id === "temperature")?.value,
      humidity: weatherSnapshot.readings.find(reading => reading.id === "humidity")?.value,
      wind: weatherSnapshot.readings.find(reading => reading.id === "wind")?.value,
   };
   const action = step === "detect" && scenario === "air-quality" && onAdvance
      ? { label: "Activar ventilación", onClick: onAdvance } : undefined;
   const startCameraScan = devices.some(device => device.kind === "camera" && !device.offline) ? () => {
      useFarmControls.getState().startScan(profile.scanDuration);
      if (scenario === "entities" && step === "detect") onAdvance?.();
   } : undefined;
   const raining = profile.weather !== "clear" && profile.weather !== "overcast";
   const readTourStage = () => {
      const state = useStages.getState();
      return (!previewOnly || (useStoryTimeline && scenario === "storm"))
         && state.active.scenario === scenario && state.active.stage === step && stage?.scene ? state : undefined;
   };
   const app = <FarmDashboard readTourSeconds={() => readTourStage()?.elapsed} readTourEvent={event => {
      if (event === "scan-complete") return useFarmControls.getState().scanCompleted;
      const state = readTourStage();
      if (event === "rescue-complete") return state?.entityRescueComplete;
      return event === "entity-at-door" ? state?.entityAtDoor : state?.entityCarried;
   }}
      snapshot={snapshot} telemetry={telemetry} action={action} scenario={scenario} step={step} visible={visible} devices={devices} windowsOpenByDefault={!weatherSettings(profile.weather).rain}
      cameraLighting={cameraLighting ?? profile}
      weatherSnapshot={{ ...weatherSnapshot, detail: "Estación exterior" }}
      weatherCondition={profile.weather} weatherWind={profile.windMode} weatherHour={weatherHour} forecast={forecast} portraitEvent={profile.portraitEvent}
      headerWeather={<WeatherCardVisual variant="header" {...weatherVisual} />}
      weather={<WeatherCardVisual variant="app" {...weatherVisual} />}
      startCameraScan={startCameraScan}
      renderCamera={selected => <CameraMonitor key={selected ?? "default"} selected={selected} devices={devices} previewOnly={previewOnly}
         visible={visible} thermal={telemetry.thermal} lighting={cameraLighting ?? profile} onScan={startCameraScan} aimAtFarmer={rescued} />}
      illustration={
      <div className="farm-sensor-art" data-rain={raining} data-scan={telemetry.thermal}
         data-ventilating={telemetry.ventilation?.mode === "manual" || telemetry.ventilation?.mode === "automatic"}>
         <SensorIllustration kind={illustrationKind[scenario]} name={snapshot.title} />
      </div>
   } />;
   return deviceFrame ? <><DeviceStatusBar time={formatSampleTime(clockMinute)} />{app}</> : app;
}
