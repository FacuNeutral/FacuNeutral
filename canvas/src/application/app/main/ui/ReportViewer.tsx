import { useLayoutEffect, useRef, useState } from "react";
import { Download, FileText, Minus, Plus, X } from "lucide-react";
import { dashboard, type MetricId } from "../config/dashboard";
import { reportStates, type reportStatus } from "../data/reportStatus";
import { formatHistoryTime, formatReading, type readingHistory } from "../data/dashboardSnapshot";

type Shape = { x: number; y: number; color: string } & (
   { width: number; height: number } |
   { text: string; size: number; bold: boolean; right: boolean }
);

const ink = "#153d36", muted = "#496861", mint = "#c2f58d", white = "#ffffff";

function page() {
   const shapes: Shape[] = [];
   function rect(x: number, y: number, width: number, height: number, color: string) {
      shapes.push({ x, y, width, height, color });
   }
   function text(x: number, y: number, text: string, size = 16, color = ink, bold = false, right = false) {
      shapes.push({ x, y, text, size, color, bold, right });
   }

   return { rect, text, shapes };
}

export function metricLabel(metric: MetricId) {
   if (metric === "water" || metric === "corn") return dashboard.sensors[metric].label + " · Jardín";
   return dashboard.sensors[metric].label.split(" · ")[0];
}

interface Summary extends ReturnType<typeof reportStatus> {
   reading: { id: MetricId; value: number; unit: string };
   min: number;
   max: number;
   average: number;
   live: boolean;
}

export function makeGeneralReport(hours: number, minute: number, summaries: Summary[]) {
   const period = hours >= 168 ? hours / 24 + " días" : hours + " h";
   const { rect, text, shapes } = page();
   const label = "Resumen general";
   const rows = summaries.map(({ reading, min, average, max, live, zone, state }) => [
      dashboard.sensors[reading.id].label.split(" · ")[0], reading.unit, ...[reading.value, min, average, max].map(formatReading),
      live ? "Lectura actual" : "Referencia", zone, reportStates[state].label,
   ]);
   const columns = ["Indicador", "Unidad", "Actual", "Mín.", "Prom.", "Máx.", "Fuente", "Zona", "Estado del promedio"];
   const csv = [["Período", "Hora", ...columns], ...rows.map(row => [period, formatHistoryTime(minute), ...row])]
      .map(row => row.join(";")).join("\r\n");
   rect(0, 0, 595, 149, ink);
   text(32, 40, dashboard.farm.name, 18, mint, true);
   text(563, 40, "REPORTE   /   " + period.toUpperCase(), 14, white, true, true);
   text(32, 91, label, 32, white, true);
   text(32, 124, "Lecturas actuales   /   Hoy " + formatHistoryTime(minute), 16, white);
   text(32, 193, "Ambiente y cuidado de las aves", 21, ink, true);
   rect(28, 220, 539, 36, ink);
   columns.slice(0, 6).forEach((name, i) => text([38, 205, 330, 403, 480, 554][i], 243, name, 14, white, true, i > 1));
   rows.forEach(([name, unit, current, min, avg, max, source, zone, status], index) => {
      const y = 256 + index * 46;
      const tone = reportStates[summaries[index].state];
      rect(28, y, 539, 46, index % 2 ? white : "#f1f6f4");
      rect(412, y + 3, 78, 40, tone.fill);
      text(38, y + 19, name + (source === "Referencia" ? " *" : ""), 13, ink, true);
      text(38, y + 35, zone, 12, muted);
      text(205, y + 28, unit, 13, muted);
      text(480, y + 20, avg, 15, tone.ink, true, true);
      text(480, y + 35, status, 11, tone.ink, true, true);
      [current, min, max].forEach((value, i) => text([330, 403, 554][i], y + 28, value, 14, ink, false, true));
   });
   text(32, 743, "* Valor de referencia.", 13, muted);
   text(32, 766, "Partículas y monóxido se evalúan respecto del historial de referencia.", 13, muted);
   rect(32, 795, 531, 1, "#ceded8");
   text(32, 822, "Poultry Track   /   Resumen de la granja", 14, muted);
   text(563, 822, "1 / 1", 14, muted, true, true);
   return { shapes, csv, name: `poultry-track-general-${hours}h`, label };
}

export function makeReport(metric: MetricId, hours: number, points: ReturnType<typeof readingHistory>, live: boolean, average: number) {
   const label = metricLabel(metric);
   const { unit } = dashboard.sensors[metric];
   const period = hours >= 168 ? hours / 24 + " días" : hours + " h";
   const values = points.map(point => point.value);
   const first = values[0];
   const rows = points.map(({ minute, value }, index) => {
      const change = first === 0 ? null : (value - first) / Math.abs(first);
      return [
         formatHistoryTime(minute).replace("−", "-"), formatReading(value),
         change === null ? "N/D" : change.toLocaleString("es-AR", { style: "percent", maximumFractionDigits: 1 }).replace(/\s/g, ""),
         index < points.length - 1 ? "Historial" : live ? "Lectura actual" : "Referencia",
      ];
   });
   const stats = [
      ["Mínimo", formatReading(Math.min(...values))], ["Promedio", formatReading(average)],
      ["Máximo", formatReading(Math.max(...values))], ["Variación", rows[rows.length - 1][2]],
   ];
   const csv = [
      ["Indicador", "Período", "Unidad", ...stats.map(([name]) => name)],
      [label, period, unit, ...stats.map(([, value]) => value)], [],
      ["Momento", "Lectura", "Unidad", "Variación desde el inicio", "Fuente"],
      ...rows.map(([time, value, change, source]) => [time, value, unit, change, source]),
   ].map(row => row.join(";")).join("\r\n");

   const { rect, text, shapes } = page();
   rect(0, 0, 595, 149, ink);
   text(32, 40, dashboard.farm.name, 18, mint, true);
   text(563, 40, "REPORTE   /   " + period.toUpperCase(), 14, white, true, true);
   text(32, 91, label, 32, white, true);
   text(32, 124, rows[0][0] + "   /   Hoy " + rows[rows.length - 1][0], 16, white);
   stats.forEach(([name, value], i) => {
      const x = 32 + i * 135;
      rect(x, 172, 126, 80, i === 3 ? mint : "#eaf4ef");
      text(x + 10, 198, name, 15, muted);
      const display = value + (i === 3 ? "" : " " + unit);
      text(x + 10, 232, display, Math.min(20, 170 / display.length), ink, true);
   });
   text(32, 298, "Detalle de lecturas", 22, ink, true);
   text(563, 298, rows.length + " muestras", 15, muted, false, true);
   [["Momento", "Lectura", "Variación", "Fuente"], ...rows].forEach((row, i) => {
      const y = 319 + i * 44;
      rect(32, y, 531, 44, !i ? ink : i === rows.length ? "#dff5e9" : i % 2 ? "#f1f6f4" : white);
      row.forEach((cell, j) => text([44, 277, 386, 410][j], y + 28,
         i && j === 1 ? cell + " " + unit : cell, 16, i ? ink : white, !i || i === rows.length, j === 1 || j === 2));
   });
   text(32, 752, "Variación respecto de la primera lectura del período.", 15, muted);
   if (!first) text(32, 774, "N/D indica que el valor inicial es cero.", 14, muted);
   rect(32, 795, 531, 1, "#ceded8");
   text(32, 822, "Poultry Track   /   Resumen de la granja", 14, muted);
   text(563, 822, "1 / 1", 14, muted, true, true);
   return { shapes, csv, name: `poultry-track-${metric}-${hours}h`, label };
}

type Report = ReturnType<typeof makeReport>;

export async function createPdf({ shapes }: Report) {
   const { jsPDF } = await import("jspdf");
   const pdf = new jsPDF({ unit: "pt", format: [595, 842], compress: true });
   for (const shape of shapes) {
      if ("width" in shape) {
         pdf.setFillColor(shape.color).rect(shape.x, shape.y, shape.width, shape.height, "F");
      } else {
         pdf.setFont("helvetica", shape.bold ? "bold" : "normal").setFontSize(shape.size).setTextColor(shape.color);
         pdf.text(shape.text, shape.x, shape.y, { align: shape.right ? "right" : "left" });
      }
   }
   return pdf.output("blob");
}

export function ReportViewer({ report, onClose }: { report: Report; onClose: () => void }) {
   const panel = useRef<HTMLDialogElement>(null);
   const [zoom, setZoom] = useState(100);
   const [pdf, setPdf] = useState("");
   const [csv, setCsv] = useState("");
   const [failed, setFailed] = useState(false);

   useLayoutEffect(() => {
      const modal = panel.current!;
      modal.showModal();
      const table = URL.createObjectURL(new Blob(["\uFEFF", report.csv], { type: "text/csv;charset=utf-8" }));
      setCsv(table);
      let active = true;
      let url = "";
      createPdf(report).then(blob => {
         if (active) {
            url = URL.createObjectURL(blob);
            setPdf(url);
         }
      }).catch(() => { if (active) setFailed(true); });
      return () => {
         active = false;
         modal.close();
         URL.revokeObjectURL(table);
         if (url) URL.revokeObjectURL(url);
      };
   }, [report]);

   return <dialog ref={panel} className="farm-pdf" aria-label="Vista previa del reporte" onCancel={onClose}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <header><FileText size={20} /><strong>Resumen del reporte</strong><button aria-label="Cerrar visor" onClick={onClose}><X size={20} /></button></header>
      <div className="farm-pdf-tools">
         <span>1 / 1</span>
         <button aria-label="Reducir zoom" disabled={zoom <= 100} onClick={() => setZoom(zoom - 25)}><Minus size={18} /></button>
         <button aria-label="Ajustar al ancho" onClick={() => setZoom(100)}>{zoom}%</button>
         <button aria-label="Ampliar" disabled={zoom >= 250} onClick={() => setZoom(zoom + 25)}><Plus size={18} /></button>
      </div>
      <div className="farm-pdf-sheet" tabIndex={0} aria-label={report.label}>
         <svg viewBox="0 0 595 842" width={zoom + "%"} fontFamily="Arial, sans-serif">
            {report.shapes.map((s, i) => "width" in s ?
               <rect key={i} x={s.x} y={s.y} width={s.width} height={s.height} fill={s.color} /> :
               <text key={i} x={s.x} y={s.y} fontSize={s.size} fontWeight={s.bold ? 700 : 400} textAnchor={s.right ? "end" : "start"} fill={s.color}>{s.text}</text>)}
         </svg>
      </div>
      <footer>
         <a href={csv} download={report.name + ".csv"} aria-label="Descargar CSV"><Download size={16} />CSV</a>
         {pdf ? <a href={pdf} download={report.name + ".pdf"}><Download size={16} />Descargar PDF</a> :
            <span role="status">{failed ? "Error al crear PDF" : "Preparando PDF…"}</span>}
      </footer>
   </dialog>;
}
