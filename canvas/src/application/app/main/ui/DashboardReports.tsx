import { lazy, Suspense, useState } from "react";
import { createPortal } from "react-dom";
import { ReportViewer, makeReport, makeGeneralReport, createPdf, metricLabel } from "./ReportViewer";
import { Download, Eye } from "lucide-react";
import { dashboard, type DashboardScenario, type MetricId } from "../config/dashboard";
import { readingHistory, reportReading, type farmSnapshots } from "../data/dashboardSnapshot";

import { reportStates, reportStatus } from "../data/reportStatus";
import LiveValue from "./LiveValue";

const ReadingHistory = lazy(() => import("./ReadingHistory"));

interface DashboardReportsProps {
   active: DashboardScenario;
   snapshots: ReturnType<typeof farmSnapshots>;
}

export default function DashboardReports({ active, snapshots }: DashboardReportsProps) {
   const [metric, setMetric] = useState<MetricId | "general">("general");
   const [period, setPeriod] = useState(dashboard.initial.reportPeriod);
   const [preview, setPreview] = useState<ReturnType<typeof makeReport>>();
   const [busy, setBusy] = useState(false);
   const [failed, setFailed] = useState(false);
   const hours = { day: dashboard.initial.historyHours, week: 168, month: 720 }[period];
   const minute = snapshots[active].sampleMinute;
   const summaries = dashboard.reports.map(entry => {
      const reading = reportReading(entry.metric, snapshots);
      const baseline = period === "day" ? reading.baseline : entry[period];
      const points = readingHistory(reading, minute, hours, baseline);
      const values = points.map(point => point.value);
      const average = values.reduce((sum, value) => sum + value, 0) / values.length;
      const live = [snapshots[active], snapshots.storm].some(snapshot => snapshot.readings.some(item => item.id === entry.metric));
      return { reading, baseline, points, average, live, min: Math.min(...values), max: Math.max(...values) };
   });
   const selected = summaries.find(item => item.reading.id === metric);
   const general = summaries.filter(({ reading }) => [snapshots["air-quality"], snapshots.supplies, snapshots.entities].some(
      area => area.readings.some(item => item.id === reading.id))).map(item => ({
         ...item, ...reportStatus({ ...item.reading, value: item.average }),
      }));

   function buildReport() {
      return selected ? makeReport(selected.reading.id, hours, selected.points, selected.live, selected.average)
         : makeGeneralReport(hours, minute, general);
   }

   async function download() {
      setBusy(true);
      setFailed(false);
      try {
         const report = buildReport();
         const link = document.createElement("a");
         const url = URL.createObjectURL(await createPdf(report));
         link.href = url;
         link.download = report.name + ".pdf";
         link.click();
         window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      } catch {
         setFailed(true);
      } finally {
         setBusy(false);
      }
   }

   return <>
      <header className="farm-page-heading"><span className="farm-kicker">Historial de la granja</span><h2>Reportes</h2><p>Revisá el ambiente del galpón, las reservas y el recuento de aves.</p></header>
      <div className="farm-report-controls" data-tour-target="report-controls">
         <label className="farm-field">Indicador<select value={metric} onChange={event => setMetric(event.currentTarget.value as typeof metric)}>
            <option value="general">General</option>
            {dashboard.reports.map(entry => <option key={entry.metric} value={entry.metric}>{metricLabel(entry.metric)}</option>)}
         </select></label>
         <div className="farm-segments" role="group" aria-label="Período del reporte">
            <button type="button" aria-pressed={period === "day"} onClick={() => setPeriod("day")}>{dashboard.initial.historyHours} h</button>
            <button type="button" data-tour-target="report-week" data-tour-click="true" aria-pressed={period === "week"} onClick={() => setPeriod("week")}>7 días</button>
            <button type="button" aria-pressed={period === "month"} onClick={() => setPeriod("month")}>30 días</button>
         </div>
      </div>
      {selected ? <>
      <div className="farm-report-stats" aria-label="Resumen del período">
         {[["Mínimo", selected.min], ["Promedio", selected.average], ["Máximo", selected.max]].map(([label, value]) => <div key={label}>
            <span>{label}</span><strong><LiveValue key={selected.reading.id} value={Number(value)} /> <small>{selected.reading.unit}</small></strong>
         </div>)}
      </div>
      <div data-tour-target="report-chart">
         <Suspense fallback={<p role="status">Cargando historial…</p>}><ReadingHistory key={selected.reading.id} reading={selected.reading} minute={minute} hours={hours} baseline={selected.baseline} /></Suspense>
      </div>
      </> : <div data-tour-target="report-chart">
         <table className="farm-report-general">
            <thead><tr><th>Indicador</th><th>Actual</th><th>Promedio</th></tr></thead>
            <tbody>{general.map(({ reading, average, live, zone, state }) => <tr key={reading.id}>
               <th scope="row"><button onClick={() => setMetric(reading.id)}>{reading.label.split(" · ")[0]}{!live && " *"}<small>{zone}</small></button></th>
               <td><LiveValue value={reading.value} /> {reading.unit}</td>
               <td><LiveValue value={average} /><small data-state={state}>{reportStates[state].label}</small></td>
            </tr>)}</tbody>
         </table>
         <p className="farm-caption">* Valor de referencia. Partículas y monóxido se evalúan respecto del historial de referencia.</p>
      </div>}
      <div className="farm-report-footer" data-tour-target="report-export">
         <button type="button" className="farm-button" aria-haspopup="dialog" onClick={() => setPreview(buildReport())}><Eye size={16} />Visualizar</button>
         <button type="button" className="farm-button farm-button-primary" disabled={busy} onClick={download}><Download size={16} />{busy ? "Preparando…" : "Descargar PDF"}</button>
      </div>
      {failed && <p role="alert">No se pudo generar el PDF. Intentá de nuevo.</p>}
      {preview && createPortal(<ReportViewer report={preview} onClose={() => setPreview(undefined)} />, document.body)}
   </>;
}
