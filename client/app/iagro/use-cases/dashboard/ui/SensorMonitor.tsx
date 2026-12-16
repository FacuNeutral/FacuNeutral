import { lazy, Suspense, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChartNoAxesCombined, CloudHail, CloudRain, Fence, LayoutGrid, Radio, TriangleAlert, Video } from "lucide-react";
import { dashboard, type DashboardScenario } from "../config/dashboard";
import { airDetailMeter, airReferences } from "../data/airReferences";
import { airReadingLevel, airState, dashboardScenarios, formatSampleTime, type DashboardReading, type DashboardSnapshot, type farmSnapshots } from "../data/dashboardSnapshot";
import { metricIcons, scenarioIcons } from "./dashboardIcons";
import CameraThumbnail, { useCameraThumbnailLighting, type CameraLighting } from "./CameraThumbnail";
import CorralIllustration from "./CorralIllustration";
import MetricVisual from "./MetricVisual";
import SuppliesIllustration from "./SuppliesIllustration";
import LiveValue, { LiveReadingUnit } from "./LiveValue";

const ReadingHistory = lazy(() => import("./ReadingHistory"));

function weatherValueTone(reading: DashboardReading) {
   const { id, value } = reading;
   const { overviewAirBands, weather, wind } = dashboard.simulation;
   if (id === "temperature" || id === "feelsLike") {
      const { criticalBelow, warningBelow, warningAbove } = overviewAirBands.temperature;
      if (value < criticalBelow || value >= 32) return "hot";
      if (value >= warningAbove) return "warm";
      return value < warningBelow ? "water" : "normal";
   }

   if (id === "humidity") {
      return { normal: "water", warning: "warm", critical: "hot" }[airState(airReadingLevel(reading).level)];
   }

   if (id === "rain") {
      const warning = weather.rainy.rain;
      if (value >= weather.hailstorm[id]) return "hot";
      return value >= warning ? "warm" : "water";
   }

   if (id === "wind" || id === "gusts") {
      const index = id === "wind" ? 0 : 1;
      if (value >= wind.gale[index]) return "hot";
      if (value >= wind.windy[index]) return "warm";
   }

   return "normal";
}

export type ScenarioAction = { label: string; onClick: () => void };

const readingKey = (reading: DashboardReading) => reading.silo?.id ?? reading.id;
const precipitationTypes = [
   { id: "rain", label: "Lluvia (Local)", icon: CloudRain },
   { id: "hail", label: "Granizo (Local)", icon: CloudHail },
] as const;
const precipitationLevels = ["Sin detección", "Leve", "Moderada", "Fuerte"] as const;

function Precipitation({ readings }: { readings: DashboardSnapshot["precipitation"] }) {
   return <section className="farm-precipitation" data-tour-target="weather-precipitation" aria-label="Intensidad de precipitación">
      {precipitationTypes.map(({ id, label, icon: Icon }) => {
         const level = readings[id];
         return <div key={id} className="farm-precipitation-reading" data-precipitation={id} data-intensity={level}>
            <span><Icon size={17} aria-hidden="true" />{label}</span>
            <strong>{precipitationLevels[level]}</strong>
            <span className="farm-precipitation-meter" aria-hidden="true">
               {[1, 2, 3].map(segment => <span key={segment} data-lit={segment <= level} />)}
            </span>
         </div>;
      })}
   </section>;
}

interface SensorMonitorProps {
   active: DashboardScenario;
   snapshots: ReturnType<typeof farmSnapshots>;
   selected: DashboardScenario;
   cameraLighting: CameraLighting;
   illustration: ReactNode;
   weather: ReactNode;
   action?: ScenarioAction;
}

export function DashboardAreas({ selected, onSelect }: { selected: DashboardScenario; onSelect: (scenario: DashboardScenario) => void }) {
   return <div className="farm-monitor-areas" role="group" aria-label="Vistas del dashboard">
            {dashboardScenarios.map(scenario => {
               const Icon = scenario === "system" ? LayoutGrid : scenario === "entities" ? Video : scenario === "air-quality" ? Fence : scenarioIcons[scenario];
               const labels = { system: "General", supplies: "Reservas", storm: "Clima", "air-quality": "Corral", entities: "Cámaras" };
               return <button type="button" key={scenario} data-tour-target={`area-${scenario}`} data-tour-click="true" aria-pressed={selected === scenario} onClick={() => onSelect(scenario)}>
                  <Icon size={18} aria-hidden="true" /><span>{labels[scenario]}</span>
               </button>;
            })}
         </div>;
}

export default function SensorMonitor({ active, snapshots, selected, cameraLighting, illustration, weather, action }: SensorMonitorProps) {
   if (selected === "air-quality") return <CorralMonitor snapshot={snapshots[selected]} lighting={cameraLighting} />;
   return <SensorDetail key={selected} area={selected} snapshot={snapshots[selected]}
            illustration={selected === active ? illustration : undefined} weather={selected === "storm" ? weather : undefined}
            action={selected === active ? action : undefined} />;
}

function CorralMonitor({ snapshot, lighting }: { snapshot: DashboardSnapshot; lighting: CameraLighting }) {
   const [mainCorral, ...otherCorrals] = dashboard.corrals;
   const [selected, setSelected] = useState<string>(mainCorral.id);
   const selectedCorral = otherCorrals.find(corral => corral.id === selected);
   const titleId = useId();
   const thumbnailLight = useCameraThumbnailLighting(lighting);
   return <section className="farm-monitor-detail" aria-labelledby={titleId}>
      <div className="farm-camera-picker farm-corral-picker" role="group" aria-label="Seleccionar corral">
         <button type="button" aria-pressed={!selectedCorral} style={thumbnailLight} onClick={() => setSelected(mainCorral.id)}>
            <CameraThumbnail name={mainCorral.cameraThumbnail} dayImage={`${import.meta.env.BASE_URL}illustrations/${mainCorral.image}`} />
            <span className="farm-camera-name">{mainCorral.name}</span>
         </button>
         {otherCorrals.map(item => <button key={item.id} type="button" aria-pressed={item.id === selectedCorral?.id}
            onClick={() => setSelected(item.id)}>
            <span className="farm-camera-thumbnail">
               <img src={`${import.meta.env.BASE_URL}illustrations/${item.image}`} alt="" />
            </span>
            <span className="farm-camera-name">{item.name}</span>
         </button>)}
      </div>
      {selectedCorral ? <>
         <div className="farm-hero">
            <div className="farm-hero-copy"><h3 id={titleId}>{snapshot.title}</h3><p>{selectedCorral.name}</p></div>
            <CorralIllustration />
         </div>
         <p className="farm-caption" role="status">Se han desactivado estos sensores</p>
      </> : <SensorDetail area="air-quality" snapshot={snapshot} titleId={titleId} subtitle={mainCorral.name} />}
   </section>;
}

function SensorDetail({ area, snapshot, illustration, weather, action, titleId, subtitle }: {
   area: DashboardScenario; snapshot: DashboardSnapshot; illustration?: ReactNode;
   weather?: ReactNode; action?: ScenarioAction; titleId?: string; subtitle?: string;
}) {
   const id = useId();
   const [metric, setMetric] = useState<string>();
   const details = useRef<HTMLElement>(null);
   const primary = snapshot.readings[0];
   const reading = snapshot.readings.find(item => readingKey(item) === metric);
   const reference = area === "air-quality" && reading ? airReferences[reading.id] : undefined;
   useEffect(() => {
      if (metric && area === "air-quality") details.current?.scrollIntoView({ block: "start" });
   }, [area, metric]);
   const Icon = metricIcons[primary.id];
   const isSupplies = area === "supplies";
   const cards = isSupplies || area === "air-quality";
   const isWeather = area === "storm";
   const selectMetric = (id: string) => setMetric(previous => previous === id ? undefined : id);
   const Wrapper = titleId ? "div" : "section";
   return <Wrapper className={titleId ? undefined : "farm-monitor-detail"} aria-labelledby={titleId ? undefined : `${id}-title`}>
      <div data-tour-target={isWeather ? "weather-summary" : undefined}>
         <div className="farm-hero" data-tour-target="sensor-hero" data-weather={!!weather}>
            <div className="farm-hero-copy">
               <h3 className={isWeather ? "sr-only" : undefined} id={titleId ?? `${id}-title`}>{snapshot.title}</h3>
               {!isWeather && <p>{subtitle ?? snapshot.zone}</p>}
               {!cards && <div className="farm-primary" data-primary-reading data-weather-value={isWeather ? weatherValueTone(primary) : undefined}><LiveValue value={primary.value} /> <small><LiveReadingUnit reading={primary} /></small></div>}
               {!isSupplies && <span className="farm-status" role="status"><LiveValue value={snapshot.status} /></span>}
            </div>
            {isSupplies ? <SuppliesIllustration />
               : area === "air-quality" ? <CorralIllustration /> : weather || illustration || <div className="farm-sensor-art"><Icon size={44} aria-hidden="true" /></div>}
         </div>
         {!isSupplies && snapshot.alert && <div className="farm-alert"><TriangleAlert size={15} aria-hidden="true" /><LiveValue value={snapshot.alert} /></div>}
         {isWeather && <Precipitation readings={snapshot.precipitation} />}
      </div>
      <div className={cards ? "farm-metric-grid" : "farm-readings"} data-tour-target="sensor-readings" data-weather-readings={isWeather || undefined} aria-label="Lecturas de sensores">
         {snapshot.readings.map(item => {
            if (cards) return <MetricVisual key={readingKey(item)} reading={item} gauge={area === "supplies"}
               expanded={metric === readingKey(item)} controls={`${id}-history`} onClick={() => selectMetric(readingKey(item))} />;
            const ReadingIcon = metricIcons[item.id];
            return <button className="farm-reading" type="button" key={item.id} aria-expanded={metric === item.id} aria-controls={`${id}-history`}
               onClick={() => selectMetric(item.id)}>
               <ReadingIcon size={17} aria-hidden="true" />
               <span>{item.label}</span>
               <strong data-weather-value={isWeather ? weatherValueTone(item) : undefined}><LiveValue value={item.value} /> <LiveReadingUnit reading={item} /></strong>
            </button>;
         })}
      </div>
      <div className="farm-context">{snapshot.detail && <p><LiveValue value={snapshot.detail} /></p>}<span><Radio size={12} aria-hidden="true" /> <LiveValue value={formatSampleTime(snapshot.sampleMinute)} /></span></div>
      <div className="farm-actions">
         {action && <button type="button" className="farm-button farm-button-primary" onClick={action.onClick}>{action.label}</button>}
         <button type="button" className="farm-button farm-history-toggle" data-tour-target="sensor-history" data-tour-click="true" aria-expanded={!!reading} aria-controls={`${id}-history`}
            onClick={() => setMetric(reading ? undefined : readingKey(primary))}><ChartNoAxesCombined size={15} aria-hidden="true" />{reading ? "Ocultar historial" : "Ver historial"}</button>
      </div>
      <div id={`${id}-history`} data-tour-target="sensor-history-chart" hidden={!reading}>
         {reading && reference && <section ref={details} className="farm-air-reference" aria-labelledby={`${id}-reference`}>
            <h4 id={`${id}-reference`}>{reading.label} · Rangos de referencia</h4>
            <dl>
               <div><dt>Bajo</dt><dd>{reference.low}</dd></div>
               <div><dt>Normal u objetivo</dt><dd>{reference.normal}</dd></div>
               <div><dt>Riesgo con la exposición</dt><dd>{reference.prolonged}</dd></div>
               <div><dt>Peligro inmediato para la vida</dt><dd>{reference.acute}</dd></div>
            </dl>
            <p>{airDetailMeter(reading).tone === "risk"
               ? "El ámbar marca una desviación del objetivo y el rojo, un nivel de mayor riesgo. Los valores de peligro inmediato corresponden a personas."
               : "El ámbar indica una lectura alta respecto de la referencia indicada."}</p>
            <div className="farm-air-reference-sources">{reference.sources.map(([label, url]) =>
               <a key={label} href={url} target="_blank" rel="noreferrer">{label}</a>)}</div>
         </section>}
         {reading && <Suspense fallback={<p role="status">Cargando historial…</p>}><ReadingHistory key={reading.silo?.id} reading={reading} minute={snapshot.sampleMinute}
            comparison={reading.id === "temperature" ? snapshot.readings.find(item => item.id === "humidity") : undefined} reveal /></Suspense>}
      </div>
   </Wrapper>;
}
