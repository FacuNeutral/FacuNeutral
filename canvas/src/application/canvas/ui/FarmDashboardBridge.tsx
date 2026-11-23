import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Video, Camera, Circle, Crosshair, MoveUp, MoveDown, MoveLeft, MoveRight, Plus, Minus, ScanEye } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { useTransitionHour } from "@/components/useTransitionHour";
import { useEditorStore } from "@/zustand/editor/editor.store";
import FarmDashboard from "@/application/app/main/FarmDashboard";
import CameraThumbnail, { useCameraThumbnailLighting, type CameraLighting } from "@/application/app/main/ui/CameraThumbnail";
import { dashboard, type DashboardScenario, type DeviceKind } from "@/application/app/main/config/dashboard";
import { airScenarioClimate, dashboardSnapshot, type DashboardTelemetry, type FarmDevice } from "@/application/app/main/data/dashboardSnapshot";
import { useFarmControls } from "@/application/app/main/data/farmControls";
import { useSensorSample } from "@/application/app/main/data/sensorSampling";
import { defaultCameraView, useFarmCameraCapture } from "../core/canvasCapture";
import { stageBoundary, stageControls } from "../data/stageSchema";
import { ventilationAnimation } from "../scene/simulation/stageRuntime";
import { corralLayouts, insideCorral } from "../scene/assemblies/corralLayout";
import { useScenarioControls } from "../state/scenarioControlsStore";
import { useStages } from "../state/stagesStore";
import SensorIllustration from "./SensorIllustration";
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

function AppWeather({ hour, seconds, weather, header = false, temperature, humidity, wind }: { hour: number; seconds: number; weather: DashboardTelemetry["weather"]; header?: boolean; temperature?: number; humidity?: number; wind?: number }) {
   return <WeatherCardVisual variant={header ? "header" : "app"} hour={useTransitionHour(hour, seconds)} weather={weather} temperature={temperature} humidity={humidity} wind={wind} />;
}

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

function CameraMonitor({ devices, selected, previewOnly, visible, thermal, lighting, onScan }: {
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
   const camera = cameras.find(device => device.id === choice) ?? cameras[0];
   const view = useFarmCameraCapture(state => state.views[camera?.id] ?? defaultCameraView);
   const adjust = useFarmCameraCapture(state => state.adjust);
   if (!camera) return <p className="farm-empty">La escena no tiene cámaras instaladas.</p>;
   const status = mode === "scanning" ? "Escaneo en curso" : mode === "result" ? "Vista infrarroja" : "Vista óptica";
   return <section className="farm-camera-panel" aria-label="Cámaras de la granja">
      <div className="farm-camera-picker" data-tour-target="camera-picker" role="group" aria-label="Seleccionar cámara" style={thumbnailLight}>
         {cameras.map((device, index) => {
            const thumbnail = cameraThumbnails[device.id];
            const tourTarget = cameras.length === 1 ? "camera-first camera-last"
               : index === 0 ? "camera-first" : index === cameras.length - 1 ? "camera-last" : undefined;
            return <button key={device.id} type="button" aria-pressed={camera.id === device.id}
               data-tour-target={tourTarget} data-tour-click={tourTarget ? "true" : undefined}
               aria-controls={feedId} onClick={() => setChoice(device.id)}>
               {thumbnail ? <CameraThumbnail name={thumbnail} />
                  : <Video size={20} aria-hidden="true" />}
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
         {!previewOnly && visible && <CameraImage key={camera.id} id={camera.id} />}
         <div className="farm-camera-placeholder"><Video size={24} aria-hidden="true" /><span>{previewOnly ? "Disponible en el recorrido con 3D activo" : "Esperando imagen de la cámara"}</span></div>
      </div>
      <div className="farm-camera-caption"><span>{camera.name}</span><span role="status">{status}</span></div>
      <div className="farm-camera-controls" role="group" aria-label="Controles de cámara">
         <button type="button" data-tour-target="camera-auto" data-tour-click="true" aria-label="Movimiento automático" aria-pressed={view.automatic} title="Movimiento automático" onClick={() => adjust(camera.id, { automatic: !view.automatic })}><ScanEye size={16} /></button>
         {([{ label: "Izquierda", icon: MoveLeft, patch: { pan: view.pan + .12 } }, { label: "Arriba", icon: MoveUp, patch: { tilt: Math.min(.8, view.tilt + .1) } }, { label: "Abajo", icon: MoveDown, patch: { tilt: Math.max(-.8, view.tilt - .1) } }, { label: "Derecha", icon: MoveRight, patch: { pan: view.pan - .12 } }] as const).map(({ label, icon: Icon, patch }) => <button key={label} type="button" aria-label={label} title={label} disabled={view.automatic} onClick={() => adjust(camera.id, patch)}><Icon size={16} /></button>)}
         <button type="button" data-tour-target="camera-aim" data-tour-click="true" aria-label="Apuntar al ave detectada" title="Apuntar al ave detectada" disabled={view.automatic} onClick={() => adjust(camera.id, { aim: view.aim + 1, pan: 0, tilt: 0 })}><Crosshair size={16} /></button>
         <button type="button" data-tour-target="camera-zoom-in" data-tour-click="true" aria-label="Acercar" title="Acercar" disabled={view.automatic} onClick={() => adjust(camera.id, { zoom: Math.min(4, view.zoom + .5) })}><Plus size={16} /></button>
         <button type="button" aria-label="Alejar" title="Alejar" disabled={view.automatic} onClick={() => adjust(camera.id, { zoom: Math.max(1, view.zoom - .5) })}><Minus size={16} /></button>
         <button type="button" aria-label="Sacar fotografía" title="Sacar fotografía"><Camera size={16} /></button>
         <button type="button" aria-label="Grabar" title="Grabar"><Circle size={14} /></button>
      </div>
      <label className="farm-setting farm-control-switch">
         <span>Modo infrarrojo</span>
         <input data-tour-target="camera-infrared" data-tour-click="true" type="checkbox" role="switch" checked={mode !== "off"} disabled={!onScan} onChange={event => setInfrared(event.currentTarget.checked)} />
         <span className="farm-switch-track" aria-hidden="true" />
      </label>
      <button type="button" className="farm-button farm-button-primary" data-tour-target="camera-scan" data-tour-click="true" disabled={!onScan || mode === "scanning"} onClick={onScan}>Escanear entidades</button>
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

interface BridgeProps {
   scenario: DashboardScenario;
   step: string;
   previewOnly?: boolean;
   visible: boolean;
   cameraLighting?: CameraLighting;
   onAdvance?: () => void;
}

export default function FarmDashboardBridge({ scenario, step, previewOnly = false, visible, cameraLighting, onAdvance }: BridgeProps) {
   const sample = useSensorSample();
   const manualVentilation = useFarmControls(state => state.ventilation);
   const [ventilationStarted, setVentilationStarted] = useState<number | null>(null);
   useEffect(() => {
      if (scenario === "air-quality") { useFarmControls.getState().setVentilation(false); setVentilationStarted(null); }
   }, [scenario]);
   useEffect(() => {
      if (manualVentilation) setVentilationStarted(performance.now());
      else setVentilationStarted(null);
   }, [manualVentilation]);
   const [coolingSeconds, setCoolingSeconds] = useState(0);
   useEffect(() => {
      if (ventilationStarted === null) { setCoolingSeconds(0); return; }
      const timer = window.setInterval(() => setCoolingSeconds((performance.now() - ventilationStarted) / 1000), 200);
      return () => clearInterval(timer);
   }, [ventilationStarted]);
   const thresholds = useFarmControls(state => state.thresholds);
   useEffect(() => {
      if (scenario === "entities" && step !== "respond") {
         useFarmControls.getState().setInfrared(false);
         useFarmCameraCapture.setState({ views: {} });
      }
   }, [scenario, step]);
   const scene = useEditorStore(state => state.db.scenarios.find(entry => entry.id === "main-3"));
   const devices = useMemo(() => {
      if (!scene) return [];
      const corrals = corralLayouts(scene, scene.objects);
      const cameraCounts = { Corral: 0, Exterior: 0 };
      return scene.objects.flatMap<FarmDevice>(object => {
         const kind = object.object === "supply-system" && (object.variant === "water" || object.variant === "corn")
            ? object.variant : typeByObject[object.object];
         if (!kind) return [];
         if (kind === "camera") {
            const area = insideCorral(object.position[0], object.position[2], corrals) ? "Corral" : "Exterior";
            const label = area === "Corral" ? dashboard.corrals[0].name : area;
            return [{ id: object.id, kind, name: `${label} ${String(++cameraCounts[area]).padStart(2, "0")}` }];
         }
         return [{ id: object.id, kind, name: dashboard.devices.types[kind].name }];
      });
   }, [scene]);
   const live = useStages(useShallow(state => {
      const stage = state.database.scenarios[scenario].find(entry => entry.id === step);
      const active = !previewOnly && state.active.scenario === scenario && state.active.stage === step;
      return {
         stage,
         elapsed: active ? stageBoundary(stage, state.elapsed) : 0,
         supply: active && scenario === "supplies" ? state.supplyLevels : null,
         carried: active && scenario === "entities" && state.entityCarried,
         rescued: active && scenario === "entities" && state.entityRescueComplete,
      };
   }));
   const base = useScenarioControls(state => state.database.profiles[scenario]);
   const previewElapsed = usePreviewTime(previewOnly && (scenario !== "system"), `${scenario}:${step}`);
   const elapsed = previewOnly ? previewElapsed : live.elapsed;
   const profile = stageControls(base, live.stage, elapsed);
   const rule = live.stage?.ventilation;
   const carried = live.carried;
   useEffect(() => {
      if (carried) useFarmControls.getState().setInfrared(false);
   }, [carried]);
   const rescued = live.rescued || live.stage?.entityRoutine === "sleep"
      || (previewOnly && live.stage?.entityRoutine === "rescue" && elapsed >= preview.rescueCompleteAt);
   const supply = live.supply ?? (previewOnly && live.stage?.supplyRoutine === "refill"
      ? { corn: previewLevel(elapsed, preview.cornRefillAt), water: previewLevel(elapsed, preview.waterRefillAt) }
      : { corn: live.stage?.supplyRoutine === "water" ? 100 : 0, water: 0 });
   const telemetry: DashboardTelemetry = {
      sample,
      airClimate: scenario === "air-quality" ? airScenarioClimate(step, manualVentilation ? coolingSeconds : 0) : undefined,
      weather: profile.weather, wind: profile.windMode, thermal: carried || rescued ? "off" : profile.infrared,
      carried, rescued, supply, deviceCount: devices.length,
      ventilation: manualVentilation !== null ? {
         ammonia: scenario === "air-quality" && manualVentilation
            ? dashboard.simulation.air.ammonia + (dashboard.simulation.reference.ammonia - dashboard.simulation.air.ammonia) * Math.min(1, coolingSeconds / dashboard.simulation.air.coolingSeconds)
            : rule?.ammoniaPpm ?? (scenario === "air-quality" ? dashboard.simulation.air.ammonia : dashboard.simulation.reference.ammonia),
         threshold: rule?.activationPpm ?? dashboard.simulation.air.threshold,
         mode: manualVentilation ? "manual" : "off",
      } : rule ? {
         ammonia: rule.ammoniaPpm, threshold: rule.activationPpm,
         mode: elapsed < rule.automaticAfterSeconds ? "manual"
            : ventilationAnimation(live.stage!, elapsed) === "high" ? "automatic" : "idle",
      } : undefined,
   };
   const snapshot = dashboardSnapshot(scenario, step, telemetry, thresholds);
   const weatherSnapshot = dashboardSnapshot("storm", step, telemetry);
   const action = step === "detect" && scenario === "air-quality" && onAdvance
      ? { label: "Activar ventilación", onClick: onAdvance } : undefined;
   const startCameraScan = devices.some(device => device.kind === "camera") ? () => {
      useFarmControls.getState().startScan(profile.scanDuration);
      if (scenario === "entities" && step === "detect") onAdvance?.();
   } : undefined;
   const raining = profile.weather !== "clear" && profile.weather !== "overcast";
   const readTourStage = () => {
      const state = useStages.getState();
      return !previewOnly && state.active.scenario === scenario && state.active.stage === step && live.stage?.scene ? state : undefined;
   };
   return <FarmDashboard readTourSeconds={() => readTourStage()?.elapsed} readTourEvent={event => event === "scan-complete" ? useFarmControls.getState().scanCompleted : event === "entity-at-door" ? readTourStage()?.entityAtDoor : readTourStage()?.entityCarried}
      snapshot={snapshot} telemetry={telemetry} action={action} scenario={scenario} step={step} visible={visible} devices={devices}
      cameraLighting={cameraLighting ?? profile}
      weatherSnapshot={{ ...weatherSnapshot, alert: undefined, detail: "Estación exterior" }}
      weatherCondition={profile.weather} weatherWind={profile.windMode} weatherHour={profile.hour ?? scene?.hour ?? 12} portraitEvent={profile.portraitEvent}
      headerWeather={<AppWeather header hour={profile.hour ?? scene?.hour ?? dashboard.initial.clockMinute / 60} seconds={profile.hourTransitionSeconds} weather={profile.weather} temperature={weatherSnapshot.readings.find(reading => reading.id === "temperature")?.value} humidity={weatherSnapshot.readings.find(reading => reading.id === "humidity")?.value} wind={weatherSnapshot.readings.find(reading => reading.id === "wind")?.value} />}
      weather={<AppWeather hour={profile.hour ?? scene?.hour ?? dashboard.initial.clockMinute / 60} seconds={profile.hourTransitionSeconds} weather={profile.weather} temperature={weatherSnapshot.readings.find(reading => reading.id === "temperature")?.value} humidity={weatherSnapshot.readings.find(reading => reading.id === "humidity")?.value} wind={weatherSnapshot.readings.find(reading => reading.id === "wind")?.value} />}
      startCameraScan={startCameraScan}
      renderCamera={selected => <CameraMonitor key={selected ?? "default"} selected={selected} devices={devices} previewOnly={previewOnly}
         visible={visible} thermal={telemetry.thermal} lighting={cameraLighting ?? profile} onScan={startCameraScan} />}
      illustration={
      <div className="farm-sensor-art" data-rain={raining} data-scan={telemetry.thermal}
         data-ventilating={telemetry.ventilation?.mode === "manual" || telemetry.ventilation?.mode === "automatic"}>
         <SensorIllustration kind={illustrationKind[scenario]} name={snapshot.title} />
      </div>
   } />;
}
