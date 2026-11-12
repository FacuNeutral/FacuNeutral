import { lazy, Suspense, useId, useState, type ReactNode } from "react";
import { ChartNoAxesCombined, Radio, TriangleAlert } from "lucide-react";
import type { DashboardScenario, MetricId } from "../config/dashboard";
import { dashboardScenarios, formatReading, formatSampleTime, readingUnit, type DashboardSnapshot, type farmSnapshots } from "../data/dashboardSnapshot";
import { metricIcons } from "./dashboardIcons";
import MetricVisual from "./MetricVisual";

const ReadingHistory = lazy(() => import("./ReadingHistory"));

export type ScenarioAction = { label: string; onClick: () => void };

interface SensorMonitorProps {
   active: DashboardScenario;
   snapshots: ReturnType<typeof farmSnapshots>;
   selected: DashboardScenario;
   onSelect: (scenario: DashboardScenario) => void;
   illustration: ReactNode;
   weather: ReactNode;
   camera?: ReactNode;
   action?: ScenarioAction;
}

export default function SensorMonitor({ active, snapshots, selected, onSelect, illustration, weather, camera, action }: SensorMonitorProps) {
   return <>
      <header className="farm-page-heading"><span className="farm-kicker">Infraestructura</span><h2>Monitoreo</h2><p>Lecturas de sensores y estado del galpón.</p></header>
         <label className="farm-field">Área de monitoreo<select value={selected} onChange={event => onSelect(event.currentTarget.value as DashboardScenario)}>
            {dashboardScenarios.map(scenario => <option key={scenario} value={scenario}>{snapshots[scenario].title}{scenario === active ? " · Escenario activo" : ""}</option>)}
         </select></label>
         <SensorDetail key={selected} area={selected} snapshot={snapshots[selected]} current={selected === active}
            illustration={selected === active ? illustration : undefined} weather={selected === "storm" ? weather : undefined}
            camera={camera} action={selected === active ? action : undefined} />
   </>;
}

function SensorDetail({ area, snapshot, current, illustration, weather, camera, action }: {
   area: DashboardScenario; snapshot: DashboardSnapshot; current: boolean; illustration: ReactNode;
   weather?: ReactNode; camera?: ReactNode; action?: ScenarioAction;
}) {
   const id = useId();
   const [metric, setMetric] = useState<MetricId>();
   const primary = snapshot.readings[0];
   const reading = snapshot.readings.find(item => item.id === metric);
   const Icon = metricIcons[primary.id];
   const cards = area === "supplies" || area === "air-quality";
   const selectMetric = (id: MetricId) => setMetric(previous => previous === id ? undefined : id);
   return <section className="farm-monitor-detail" aria-labelledby={`${id}-title`}>
      <div className="farm-hero" data-weather={!!weather}>
         <div className="farm-hero-copy">
            <span className="farm-badge">{current ? "Escenario activo" : weather || camera ? "Entorno simulado" : "Referencia del turno"}</span>
            <h3 id={`${id}-title`}>{snapshot.title}</h3>
            <p>{snapshot.zone}</p>
            {!cards && <div className="farm-primary" data-primary-reading>{formatReading(primary.value)} <small>{readingUnit(primary)}</small></div>}
            <span className="farm-status" role="status">{snapshot.status}</span>
         </div>
         {weather || illustration || <div className="farm-sensor-art"><Icon size={44} aria-hidden="true" /></div>}
      </div>
      {camera && action && <div className="farm-actions farm-camera-actions">
         <button type="button" className="farm-button farm-button-primary" onClick={action.onClick}>{action.label}</button>
      </div>}
      {camera}
      {snapshot.alert && <div className="farm-alert"><TriangleAlert size={15} aria-hidden="true" />{snapshot.alert}</div>}
      <div className={cards ? "farm-metric-grid" : "farm-readings"} aria-label="Lecturas de sensores">
         {snapshot.readings.map(item => {
            if (cards) return <MetricVisual key={item.id} reading={item} gauge={area === "supplies"}
               expanded={metric === item.id} controls={`${id}-history`} onClick={() => selectMetric(item.id)} />;
            const ReadingIcon = metricIcons[item.id];
            return <button className="farm-reading" type="button" key={item.id} aria-expanded={metric === item.id} aria-controls={`${id}-history`}
               onClick={() => selectMetric(item.id)}>
               <ReadingIcon size={17} aria-hidden="true" />
               <span>{item.label}</span>
               <strong>{formatReading(item.value)} {readingUnit(item)}</strong>
            </button>;
         })}
      </div>
      <div className="farm-context"><p>{snapshot.detail}</p><span><Radio size={12} aria-hidden="true" /> {formatSampleTime(snapshot.sampleMinute)}</span></div>
      <div className="farm-actions">
         {action && !camera && <button type="button" className="farm-button farm-button-primary" onClick={action.onClick}>{action.label}</button>}
         <button type="button" className="farm-button" aria-expanded={!!reading} aria-controls={`${id}-history`}
            onClick={() => setMetric(reading ? undefined : primary.id)}><ChartNoAxesCombined size={15} aria-hidden="true" />{reading ? "Ocultar historial" : "Ver historial"}</button>
      </div>
      <div id={`${id}-history`} hidden={!reading}>
         {reading && <Suspense fallback={<p role="status">Cargando historial…</p>}><ReadingHistory reading={reading} minute={snapshot.sampleMinute}
            comparison={reading.id === "temperature" ? snapshot.readings.find(item => item.id === "humidity") : undefined} reveal /></Suspense>}
      </div>
   </section>;
}
