import { useId, type CSSProperties } from "react";
import { Star } from "lucide-react";
import { airDetailMeter } from "../data/airReferences";
import { airReadingLevel, airState, formatReading, reserveState, type DashboardReading } from "../data/dashboardSnapshot";
import { metricIcons } from "./dashboardIcons";
import AirMeter from "./AirMeter";
import LiveValue from "./LiveValue";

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
   const level = Math.max(0, Math.min(reading.value, 100));
   const capacity = reading.silo?.capacity ?? 0;
   const quantity = (level / 100) * capacity;
   const style = { "--metric-level": level, "--metric-empty": `${35 - level * .35}px` } as CSSProperties;
   return <button type="button" className="farm-metric-visual" data-metric={reading.id} data-gauge={gauge} data-state={gauge ? undefined : airState(airReadingLevel(reading).level)} style={style}
      data-tour-target={gauge && (reading.silo?.id === "yard-water" || reading.silo?.id === "main-feed") ? "supply-affected" : !gauge && ["ammonia", "indoorTemperature", "indoorHumidity", "indoorFeelsLike"].includes(reading.id) ? "sensor-air-affected" : reading.id === "airSpeed" ? "sensor-airflow" : undefined}
      data-reserve-state={gauge ? reserveState(reading.value) : undefined}
      aria-expanded={expanded} aria-controls={controls} onClick={onClick}>
      <span className="farm-metric-name">
         {!gauge && <Icon size={16} aria-hidden="true" />}
         {reading.silo ? <span><strong className="farm-silo-name">
            {reading.silo.important && <span className="farm-silo-priority"><Star size={12} aria-hidden="true" /><span className="sr-only">Silo importante. </span></span>}
            {reading.silo.name}
         </strong>{reading.label}</span> : reading.label}
      </span>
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
      <span className="farm-metric-number"><strong><LiveValue value={reading.value} /></strong><small>{reading.unit}</small></span>
      {gauge && Number.isFinite(level) && Number.isFinite(capacity) && capacity > 0 &&
         <small className="farm-metric-equivalent">
            ≈ <LiveValue value={Math.round(quantity * 10) / 10} /> / {formatReading(capacity)} {reading.id === "water" ? "L" : "kg"}
         </small>}
      {reading.id === "carbonDioxide" && <small className="farm-metric-equivalent"><LiveValue value={reading.value * 10000} /> ppm</small>}
      {!gauge && <AirMeter {...airDetailMeter(reading)} />}
   </button>;
}
