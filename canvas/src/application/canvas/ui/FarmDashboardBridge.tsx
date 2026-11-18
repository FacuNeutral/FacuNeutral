import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Video } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { useTransitionHour } from "@/components/useTransitionHour";
import { useEditorStore } from "@/zustand/editor/editor.store";
import FarmDashboard from "@/application/app/main/FarmDashboard";
import CameraThumbnail, { useCameraThumbnailLighting, type CameraLighting } from "@/application/app/main/ui/CameraThumbnail";
import { dashboard, type DashboardScenario, type DeviceKind } from "@/application/app/main/config/dashboard";
import { airScenarioClimate, dashboardSnapshot, type DashboardTelemetry, type FarmDevice } from "@/application/app/main/data/dashboardSnapshot";
import { useFarmControls } from "@/application/app/main/data/farmControls";
import { useSensorSample } from "@/application/app/main/data/sensorSampling";
import { useFarmCameraCapture } from "../core/canvasCapture";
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
   if (!camera) return <p className="farm-empty">La escena no tiene cámaras instaladas.</p>;
   const status = mode === "scanning" ? "Escaneo en curso" : mode === "result" ? "Vista infrarroja" : "Vista óptica";
   return <section className="farm-camera-panel" aria-label="Cámaras de la granja">
      <div className="farm-camera-picker" role="group" aria-label="Seleccionar cámara" style={thumbnailLight}>
         {cameras.map(device => {
            const thumbnail = cameraThumbnails[device.id];
            return <button key={device.id} type="button" aria-pressed={camera.id === device.id}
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
         <button type="button" className="farm-camera-show-all" aria-expanded={showAll}
            aria-controls={extraCamerasId} onClick={() => setShowAll(previous => !previous)}>
            {showAll ? "Cerrar" : "Ver todas"}
         </button>
      </>}
      <div id={feedId} className="farm-camera-screen">
         {!previewOnly && visible && <CameraImage key={camera.id} id={camera.id} />}
         <div className="farm-camera-placeholder"><Video size={24} aria-hidden="true" /><span>{previewOnly ? "Disponible en el recorrido con 3D activo" : "Esperando imagen de la cámara"}</span></div>
      </div>
      <div className="farm-camera-caption"><span>{camera.name}</span><span role="status">{status}</span></div>
      <label className="farm-setting farm-control-switch">
         <span>Modo infrarrojo</span>
         <input type="checkbox" role="switch" checked={mode !== "off"} disabled={!onScan} onChange={event => setInfrared(event.currentTarget.checked)} />
         <span className="farm-switch-track" aria-hidden="true" />
      </label>
      <button type="button" className="farm-button farm-button-primary" disabled={!onScan || mode === "scanning"} onClick={onScan}>Escanear entidades</button>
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
   const thresholds = useFarmControls(state => state.thresholds);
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
         coolingElapsed: active && scenario === "air-quality" ? Math.floor(state.elapsed * 5) / 5 : 0,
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
   const rescued = live.rescued || live.stage?.entityRoutine === "sleep"
      || (previewOnly && live.stage?.entityRoutine === "rescue" && elapsed >= preview.rescueCompleteAt);
   const supply = live.supply ?? (previewOnly && live.stage?.supplyRoutine === "refill"
      ? { corn: previewLevel(elapsed, preview.cornRefillAt), water: previewLevel(elapsed, preview.waterRefillAt) }
      : { corn: live.stage?.supplyRoutine === "water" ? 100 : 0, water: 0 });
   const telemetry: DashboardTelemetry = {
      sample,
      airClimate: scenario === "air-quality" ? airScenarioClimate(step, manualVentilation === false ? 0 : previewOnly ? previewElapsed : live.coolingElapsed) : undefined,
      weather: profile.weather, wind: profile.windMode, thermal: carried || rescued ? "off" : profile.infrared,
      carried, rescued, supply, deviceCount: devices.length,
      ventilation: manualVentilation !== null ? {
         ammonia: rule?.ammoniaPpm ?? (scenario === "air-quality" ? dashboard.simulation.air.ammonia : dashboard.simulation.reference.ammonia),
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
   const startCameraScan = !previewOnly && devices.some(device => device.kind === "camera") ? () => {
      useFarmControls.getState().startScan(profile.scanDuration);
      if (scenario === "entities" && step === "detect") onAdvance?.();
   } : undefined;
   const raining = profile.weather !== "clear" && profile.weather !== "overcast";
   return <FarmDashboard snapshot={snapshot} telemetry={telemetry} action={action} scenario={scenario} step={step} visible={visible} devices={devices}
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
