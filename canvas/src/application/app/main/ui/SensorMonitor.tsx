import { lazy, Suspense, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChartNoAxesCombined, LayoutGrid, Radio, TriangleAlert, Video } from "lucide-react";
import type { DashboardScenario, MetricId } from "../config/dashboard";
import { airDetailMeter, airReferences } from "../data/airReferences";
import { dashboardScenarios, formatReading, formatSampleTime, readingUnit, type DashboardSnapshot, type farmSnapshots } from "../data/dashboardSnapshot";
import { metricIcons, scenarioIcons } from "./dashboardIcons";
import MetricVisual from "./MetricVisual";

const ReadingHistory = lazy(() => import("./ReadingHistory"));

export type ScenarioAction = { label: string; onClick: () => void };

interface SensorMonitorProps {
   active: DashboardScenario;
   snapshots: ReturnType<typeof farmSnapshots>;
   selected: DashboardScenario;
   illustration: ReactNode;
   weather: ReactNode;
   action?: ScenarioAction;
}

export function DashboardAreas({ selected, onSelect }: { selected: DashboardScenario; onSelect: (scenario: DashboardScenario) => void }) {
   return <div className="farm-monitor-areas" role="group" aria-label="Vistas del dashboard">
            {dashboardScenarios.map(scenario => {
               const Icon = scenario === "system" ? LayoutGrid : scenario === "entities" ? Video : scenarioIcons[scenario];
               const labels = { system: "General", supplies: "Reservas", storm: "Clima", "air-quality": "Aire", entities: "Cámaras" };
               return <button type="button" key={scenario} aria-pressed={selected === scenario} onClick={() => onSelect(scenario)}>
                  <Icon size={18} aria-hidden="true" /><span>{labels[scenario]}</span>
               </button>;
            })}
         </div>;
}

export default function SensorMonitor({ active, snapshots, selected, illustration, weather, action }: SensorMonitorProps) {
   return <SensorDetail key={selected} area={selected} snapshot={snapshots[selected]}
            illustration={selected === active ? illustration : undefined} weather={selected === "storm" ? weather : undefined}
            action={selected === active && selected !== "air-quality" ? action : undefined} />;
}

function SensorDetail({ area, snapshot, illustration, weather, action }: {
   area: DashboardScenario; snapshot: DashboardSnapshot; illustration: ReactNode;
   weather?: ReactNode; action?: ScenarioAction;
}) {
   const id = useId();
   const [metric, setMetric] = useState<MetricId>();
   const details = useRef<HTMLElement>(null);
   const primary = snapshot.readings[0];
   const reading = snapshot.readings.find(item => item.id === metric);
   const reference = area === "air-quality" && reading ? airReferences[reading.id] : undefined;
   useEffect(() => {
      if (metric && area === "air-quality") details.current?.scrollIntoView({ block: "start" });
   }, [area, metric]);
   const Icon = metricIcons[primary.id];
   const cards = area === "supplies" || area === "air-quality";
   const selectMetric = (id: MetricId) => setMetric(previous => previous === id ? undefined : id);
   return <section className="farm-monitor-detail" aria-labelledby={`${id}-title`}>
      <div className="farm-hero" data-weather={!!weather}>
         <div className="farm-hero-copy">
            <h3 id={`${id}-title`}>{snapshot.title}</h3>
            <p>{snapshot.zone}</p>
            {!cards && <div className="farm-primary" data-primary-reading>{formatReading(primary.value)} <small>{readingUnit(primary)}</small></div>}
            <span className="farm-status" role="status">{snapshot.status}</span>
         </div>
         {weather || illustration || <div className="farm-sensor-art"><Icon size={44} aria-hidden="true" /></div>}
      </div>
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
      <div className="farm-context">{snapshot.detail && <p>{snapshot.detail}</p>}<span><Radio size={12} aria-hidden="true" /> {formatSampleTime(snapshot.sampleMinute)}</span></div>
      <div className="farm-actions">
         {action && <button type="button" className="farm-button farm-button-primary" onClick={action.onClick}>{action.label}</button>}
         <button type="button" className="farm-button" aria-expanded={!!reading} aria-controls={`${id}-history`}
            onClick={() => setMetric(reading ? undefined : primary.id)}><ChartNoAxesCombined size={15} aria-hidden="true" />{reading ? "Ocultar historial" : "Ver historial"}</button>
      </div>
      <div id={`${id}-history`} hidden={!reading}>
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
         {reading && <Suspense fallback={<p role="status">Cargando historial…</p>}><ReadingHistory reading={reading} minute={snapshot.sampleMinute}
            comparison={reading.id === "temperature" ? snapshot.readings.find(item => item.id === "humidity") : undefined} reveal /></Suspense>}
      </div>
   </section>;
}
