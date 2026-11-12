import { useId, type CSSProperties } from "react";
import { formatReading, type DashboardReading } from "../data/dashboardSnapshot";
import { metricIcons } from "./dashboardIcons";

interface MetricVisualProps {
   reading: DashboardReading;
   gauge: boolean;
   expanded: boolean;
   controls: string;
   onClick: () => void;
}

export default function MetricVisual({ reading, gauge, expanded, controls, onClick }: MetricVisualProps) {
   const id = useId();
   const Icon = metricIcons[reading.id];
   const values = [...reading.baseline, reading.value];
   const min = Math.min(...values), range = Math.max(...values) - min || 1;
   const points = values.map((value, index) => `${index * 76 / (values.length - 1)},${22 - (value - min) * 20 / range}`).join(" ");
   const level = Math.max(0, Math.min(reading.value, 100));
   const style = { "--metric-level": level, "--metric-empty": `${35 - level * .35}px` } as CSSProperties;
   return <button type="button" className="farm-metric-visual" data-metric={reading.id} data-gauge={gauge} style={style}
      aria-expanded={expanded} aria-controls={controls} onClick={onClick}>
      <span className="farm-metric-name">{!gauge && <Icon size={16} aria-hidden="true" />}{reading.label}</span>
      {gauge && <span className="farm-level-art" aria-hidden="true">
         <svg viewBox="0 0 92 92">
            <defs><clipPath id={id + "-fill"}><circle cx="46" cy="46" r="18" /></clipPath></defs>
            <circle className="farm-level-track" cx="46" cy="46" r="36" fill="none" strokeWidth="6" />
            <circle className="farm-level-ring" cx="46" cy="46" r="36" fill="none" strokeWidth="6" pathLength="100" transform="rotate(-90 46 46)" />
            <circle className="farm-level-core" cx="46" cy="46" r="18" />
            <g clipPath={`url(#${id}-fill)`}><g className="farm-level-fill">
               <path d="M8 29Q18 25 28 29T48 29T68 29T88 29V67H8Z" />
            </g></g>
         </svg>
         <Icon size={20} />
      </span>}
      <span className="farm-metric-number"><strong>{formatReading(reading.value)}</strong><small>{reading.unit}</small></span>
      {reading.id === "carbonDioxide" && <small className="farm-metric-equivalent">{formatReading(reading.value * 10000)} ppm</small>}
      {!gauge && <svg className="farm-metric-trend" viewBox="-1 0 78 24" aria-hidden="true">
         <polyline points={points} pathLength="1" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>}
   </button>;
}
