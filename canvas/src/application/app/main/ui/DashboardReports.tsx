import { lazy, Suspense, useState } from "react";
import { Download } from "lucide-react";
import { dashboard, type DashboardScenario, type MetricId } from "../config/dashboard";
import { formatHistoryTime, formatReading, readingHistory, reportReading, type farmSnapshots } from "../data/dashboardSnapshot";

import LiveValue from "./LiveValue";

const ReadingHistory = lazy(() => import("./ReadingHistory"));

interface DashboardReportsProps {
   active: DashboardScenario;
   snapshots: ReturnType<typeof farmSnapshots>;
   initialMetric: MetricId;
}

export default function DashboardReports({ active, snapshots, initialMetric }: DashboardReportsProps) {
   const [metric, setMetric] = useState(initialMetric);
   const [period, setPeriod] = useState(dashboard.initial.reportPeriod);
   const [downloadMessage, setDownloadMessage] = useState("");
   const reading = reportReading(metric, snapshots);
   const report = dashboard.reports.find(entry => entry.metric === metric);
   const hours = period === "week" ? 168 : dashboard.initial.historyHours;
   const baseline = period === "week" ? report?.week : undefined;
   const minute = snapshots[active].sampleMinute;
   const points = readingHistory(reading, minute, hours, baseline);
   const values = points.map(point => point.value);
   const average = values.reduce((sum, value) => sum + value, 0) / values.length;
   const followsCanvas = [snapshots[active], snapshots.storm].some(snapshot => snapshot.readings.some(item => item.id === metric));

   function download() {
      const source = followsCanvas ? "Escenario activo" : "Referencia";
      const lines = ["Período;Lectura;Unidad;Fuente", ...points.map((point, index) => [
         formatHistoryTime(point.minute), formatReading(point.value), reading.unit,
         index === points.length - 1 ? source : "Historial simulado",
      ].join(";"))];
      const url = URL.createObjectURL(new Blob(["\uFEFF", lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `poultry-track-${metric}-${hours}h.csv`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setDownloadMessage("Reporte CSV descargado.");
   }

   return <>
      <header className="farm-page-heading"><span className="farm-kicker">Historial de la granja</span><h2>Reportes</h2><p>Consultá tendencias de ambiente, reservas y producción.</p></header>
      <div className="farm-report-controls" data-tour-target="report-controls">
         <label className="farm-field">Indicador<select value={metric} onChange={event => { setMetric(event.currentTarget.value as MetricId); setDownloadMessage(""); }}>
            {dashboard.reports.map(entry => <option key={entry.metric} value={entry.metric}>{dashboard.sensors[entry.metric].label}</option>)}
         </select></label>
         <div className="farm-segments" role="group" aria-label="Período del reporte">
            <button type="button" aria-pressed={period === "day"} onClick={() => { setPeriod("day"); setDownloadMessage(""); }}>{dashboard.initial.historyHours} h</button>
            <button type="button" data-tour-target="report-week" data-tour-click="true" aria-pressed={period === "week"} onClick={() => { setPeriod("week"); setDownloadMessage(""); }}>7 días</button>
         </div>
      </div>
      <div className="farm-report-stats" aria-label="Resumen del período">
         {[["Mínimo", Math.min(...values)], ["Promedio", average], ["Máximo", Math.max(...values)]].map(([label, value]) => <div key={label}>
            <span>{label}</span><strong><LiveValue key={reading.id} value={Number(value)} /> <small>{reading.unit}</small></strong>
         </div>)}
      </div>
      <div data-tour-target="report-chart">
         <Suspense fallback={<p role="status">Cargando historial…</p>}><ReadingHistory key={reading.id} reading={reading} minute={minute} hours={hours} baseline={baseline} /></Suspense>
      </div>
      <div className="farm-report-footer" data-tour-target="report-export">
         <button type="button" className="farm-button farm-button-primary" onClick={download}><Download size={16} aria-hidden="true" />Descargar CSV</button>
      </div>
      {downloadMessage && <p className="farm-caption" role="status">{downloadMessage}</p>}
   </>;
}
