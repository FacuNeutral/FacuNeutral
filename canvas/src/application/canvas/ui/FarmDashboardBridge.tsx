import { useEffect, useMemo, useRef, useState } from "react";
import { Video } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { useTransitionHour } from "@/components/useTransitionHour";
import { useEditorStore } from "@/zustand/editor/editor.store";
import FarmDashboard from "@/application/app/main/FarmDashboard";
import { dashboard, type DashboardScenario, type DeviceKind } from "@/application/app/main/config/dashboard";
import { dashboardSnapshot, type DashboardTelemetry, type FarmDevice } from "@/application/app/main/data/dashboardSnapshot";
import { useFarmCameraCapture } from "../core/canvasCapture";
import { stageBoundary, stageControls } from "../data/stageSchema";
import { ventilationAnimation } from "../scene/simulation/stageRuntime";
import { useScenarioControls } from "../state/scenarioControlsStore";
import { useStages } from "../state/stagesStore";
import SensorIllustration from "./SensorIllustration";
import { WeatherCardVisual } from "./EnvironmentWeatherCard";
import "./sensor-introduction.css";

const illustrationKind = { system: "internet", supplies: "supplies", storm: "weather", "air-quality": "air", entities: "camera" };
const { preview } = dashboard.simulation;
const typeByObject: Partial<Record<string, DeviceKind>> = { "sensor-01": "air", "sensor-02": "weather", "sensor-camera": "camera" };

function AppWeather({ hour, seconds, weather, header = false, temperature, humidity, wind }: { hour: number; seconds: number; weather: DashboardTelemetry["weather"]; header?: boolean; temperature?: number; humidity?: number; wind?: number }) {
   return <WeatherCardVisual variant={header ? "header" : "app"} hour={useTransitionHour(hour, seconds)} weather={weather} temperature={temperature} humidity={humidity} wind={wind} />;
}

function CameraImage({ id }: { id: string }) {
   const target = useRef<HTMLCanvasElement>(null);
   useEffect(() => {
      const canvas = target.current;
      if (!canvas) return;
      const stop = () => {
         if (useFarmCameraCapture.getState().request?.canvas === canvas) useFarmCameraCapture.setState({ request: null });
      };
      const observer = new IntersectionObserver(([entry]) => {
         if (entry.isIntersecting && canvas.isConnected) useFarmCameraCapture.setState({ request: { id, canvas } });
         else stop();
      });
      observer.observe(canvas);
      return () => { observer.disconnect(); stop(); };
   }, [id]);
   return <canvas ref={target} width={384} height={216} aria-label="Vista 3D desde la cámara" />;
}

function CameraMonitor({ devices, selected, previewOnly, visible, thermal }: {
   devices: FarmDevice[]; selected?: string; previewOnly: boolean; visible: boolean; thermal: DashboardTelemetry["thermal"];
}) {
   const cameras = devices.filter(device => device.kind === "camera");
   const [choice, setChoice] = useState(selected);
   const camera = cameras.find(device => device.id === choice) ?? cameras[0];
   if (!camera) return <p className="farm-empty">La escena no tiene cámaras instaladas.</p>;
   const status = thermal === "scanning" ? "Escaneo infrarrojo" : thermal === "result" ? "Resultado térmico" : "Vista óptica";
   return <section className="farm-camera-panel" aria-label="Cámaras de la granja">
      <label className="farm-field">Cámara del Canvas<select value={camera.id} onChange={event => setChoice(event.currentTarget.value)}>
         {cameras.map(device => <option key={device.id} value={device.id}>{device.name} · {device.id}</option>)}
      </select></label>
      <div className="farm-camera-screen">
         {!previewOnly && visible && <CameraImage key={camera.id} id={camera.id} />}
         <div className="farm-camera-placeholder"><Video size={24} aria-hidden="true" /><span>{previewOnly ? "Disponible en el recorrido con 3D activo" : "Esperando imagen de la cámara"}</span></div>
      </div>
      <div className="farm-camera-caption"><span>{camera.id}</span><span>{status}</span></div>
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
   onAdvance?: () => void;
}

export default function FarmDashboardBridge({ scenario, step, previewOnly = false, visible, onAdvance }: BridgeProps) {
   const scene = useEditorStore(state => state.db.scenarios.find(entry => entry.id === "main-3"));
   const devices = useMemo(() => {
      let cameraCount = 0;
      return (scene?.objects ?? []).flatMap(object => {
         const kind = object.object === "supply-system" && (object.variant === "water" || object.variant === "corn")
            ? object.variant : typeByObject[object.object];
         if (!kind) return [];
         const baseName = dashboard.devices.types[kind].name;
         const name = kind === "camera" ? `${baseName} ${String(++cameraCount).padStart(2, "0")}` : baseName;
         return [{ id: object.id, kind, name }];
      });
   }, [scene?.objects]);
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
   const rescued = live.rescued || live.stage?.entityRoutine === "sleep"
      || (previewOnly && live.stage?.entityRoutine === "rescue" && elapsed >= preview.rescueCompleteAt);
   const supply = live.supply ?? (previewOnly && live.stage?.supplyRoutine === "refill"
      ? { corn: previewLevel(elapsed, preview.cornRefillAt), water: previewLevel(elapsed, preview.waterRefillAt) }
      : { corn: live.stage?.supplyRoutine === "water" ? 100 : 0, water: 0 });
   const telemetry: DashboardTelemetry = {
      weather: profile.weather, wind: profile.windMode, thermal: carried || rescued ? "off" : profile.infrared,
      carried, rescued, supply, deviceCount: devices.length,
      ventilation: rule ? {
         ammonia: rule.ammoniaPpm, threshold: rule.activationPpm,
         mode: elapsed < rule.automaticAfterSeconds ? "manual"
            : ventilationAnimation(live.stage!, elapsed) === "high" ? "automatic" : "idle",
      } : undefined,
   };
   const snapshot = dashboardSnapshot(scenario, step, telemetry);
   const weatherSnapshot = dashboardSnapshot("storm", step, telemetry);
   const action = step === "detect" && onAdvance
      ? scenario === "entities" ? { label: "Iniciar escaneo", onClick: onAdvance }
         : scenario === "air-quality" ? { label: "Activar ventilación", onClick: onAdvance } : undefined
      : undefined;
   const raining = profile.weather !== "clear" && profile.weather !== "overcast";
   return <FarmDashboard snapshot={snapshot} telemetry={telemetry} action={action} scenario={scenario} step={step} visible={visible} devices={devices}
      weatherSnapshot={{ ...weatherSnapshot, alert: undefined, detail: "Lecturas de la estación exterior del entorno simulado." }}
      weatherCondition={profile.weather} weatherWind={profile.windMode} weatherHour={profile.hour ?? scene?.hour ?? 12} portraitEvent={profile.portraitEvent}
      headerWeather={<AppWeather header hour={profile.hour ?? scene?.hour ?? dashboard.initial.clockMinute / 60} seconds={profile.hourTransitionSeconds} weather={profile.weather} temperature={weatherSnapshot.readings.find(reading => reading.id === "temperature")?.value} humidity={weatherSnapshot.readings.find(reading => reading.id === "humidity")?.value} wind={weatherSnapshot.readings.find(reading => reading.id === "wind")?.value} />}
      weather={<AppWeather hour={profile.hour ?? scene?.hour ?? dashboard.initial.clockMinute / 60} seconds={profile.hourTransitionSeconds} weather={profile.weather} />}
      renderCamera={selected => <CameraMonitor key={selected ?? "default"} selected={selected} devices={devices} previewOnly={previewOnly}
         visible={visible} thermal={carried ? "off" : profile.infrared} />}
      illustration={
      <div className="farm-sensor-art" data-rain={raining} data-scan={telemetry.thermal}
         data-ventilating={telemetry.ventilation?.mode === "manual" || telemetry.ventilation?.mode === "automatic"}>
         <SensorIllustration kind={illustrationKind[scenario]} name={snapshot.title} />
      </div>
   } />;
}
