import { Bell, ChartNoAxesCombined, ChevronRight, TriangleAlert } from "lucide-react";
import { dashboard, type DashboardScenario } from "../config/dashboard";
import { formatReading, formatSampleTime, type DashboardReading, type FarmAlert, type farmSnapshots } from "../data/dashboardSnapshot";
import { metricIcons } from "./dashboardIcons";

interface DashboardOverviewProps {
   active: DashboardScenario;
   snapshots: ReturnType<typeof farmSnapshots>;
   recent?: FarmAlert;
   problems: FarmAlert[];
   onOpenMonitor: (scenario: DashboardScenario) => void;
   onOpenAlerts: () => void;
   onOpenReports: () => void;
}

export default function DashboardOverview({ active, snapshots, recent, problems, onOpenMonitor, onOpenAlerts, onOpenReports }: DashboardOverviewProps) {
   const recentStatus = recent?.active ? "Condición activa" : "Actividad reciente";
   return <>
      <header className="farm-page-heading farm-overview-heading">
         <div><span className="farm-kicker">{dashboard.farm.site} · Operación diaria</span><h2>Panel de la granja</h2></div>
         <span className="farm-badge farm-simulation">Simulación</span>
      </header>
      <div className="farm-overview-grid">
         <div className="farm-kpis" aria-label="Indicadores clave">
            {dashboard.overview.map(card => {
               const reading = snapshots[card.scenario].readings.find(item => item.id === card.metric)!;
               const related = problems.filter(alert => alert.scenario === card.scenario);
               const severity = related.some(alert => alert.severity === "critical") ? "critical" : related.length ? "warning" : undefined;
               return <KpiCard key={card.metric} reading={reading} label={card.label} active={card.scenario === active} severity={severity} onClick={() => onOpenMonitor(card.scenario)} />;
            })}
         </div>
         <div className="farm-stack farm-overview-links">
            {recent && <button type="button" className="farm-link-card" data-severity={problems.find(alert => alert.id === recent.id)?.severity} onClick={onOpenAlerts}>
               <span className="farm-icon-tile">{recent.severity === "warning" ? <TriangleAlert size={17} aria-hidden="true" /> : <Bell size={17} aria-hidden="true" />}</span>
               <span><strong>{recent.title}</strong><small>{recentStatus} · {formatSampleTime(recent.minute)}</small></span>
               <ChevronRight size={16} aria-hidden="true" />
            </button>}
            <button type="button" className="farm-link-card" onClick={onOpenReports}>
               <span className="farm-icon-tile"><ChartNoAxesCombined size={17} aria-hidden="true" /></span>
               <span><strong>Historial de lecturas</strong><small>Tendencias y exportación CSV</small></span>
               <ChevronRight size={16} aria-hidden="true" />
            </button>
         </div>
      </div>
   </>;
}

function KpiCard({ reading, label, active, severity, onClick }: { reading: DashboardReading; label: string; active: boolean; severity?: "warning" | "critical"; onClick: () => void }) {
   const Icon = metricIcons[reading.id];
   const samples = [...reading.baseline, reading.value];
   const low = Math.min(...samples);
   const range = Math.max(...samples) - low || 1;
   const trend = samples.map((value, index) => `${index * 74 / (samples.length - 1)},${24 - (value - low) * 22 / range}`).join(" ");
   return <button type="button" className="farm-kpi" data-active={active} data-severity={severity} onClick={onClick}>
      <span className="farm-kpi-top"><span className="farm-icon-tile"><Icon size={16} aria-hidden="true" /></span><span className="farm-kpi-source">{active ? "Escenario" : reading.id === "temperature" ? "Entorno" : "Referencia"}</span></span>
      <span className="farm-kpi-label">{label}</span>
      <span className="farm-kpi-value"><strong>{formatReading(reading.value)}</strong><small>{reading.total === undefined ? reading.unit : `/ ${reading.total}`}</small></span>
      <svg className="farm-sparkline" width="76" height="26" viewBox="-1 0 76 26" aria-hidden="true"><polyline points={trend} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
   </button>;
}
