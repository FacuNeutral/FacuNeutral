import { useId, type CSSProperties } from "react";
import { ArrowUpRight, Bell, ChevronRight, CloudSun, Container, Thermometer, TriangleAlert, Wind } from "lucide-react";
import { dashboard, type DashboardScenario } from "../config/dashboard";
import { airReadingLevel, airState, airStateLabels, formatReading, formatSampleTime, type FarmAlert, type farmSnapshots } from "../data/dashboardSnapshot";
import SensorIllustration from "@/application/canvas/ui/SensorIllustration";
import { WeatherIllustration } from "@/application/canvas/ui/EnvironmentWeatherCard";
import { WEATHER_SETTINGS } from "@/application/canvas/environment/weather/weatherMode";
import AirMeter from "./AirMeter";

interface DashboardOverviewProps {
   active: DashboardScenario;
   snapshots: ReturnType<typeof farmSnapshots>;
   recent: FarmAlert[];
   onOpenMonitor: (scenario: DashboardScenario) => void;
   onOpenAlert: (alert: FarmAlert) => void;
   onOpenReports: () => void;
   hour: number;
}

export default function DashboardOverview({ active, snapshots, recent, onOpenMonitor, onOpenAlert, onOpenReports, hour }: DashboardOverviewProps) {
   const air = snapshots["air-quality"];
   const ammonia = air.readings.find(item => item.id === "ammonia")!;
   const temperature = snapshots.storm.readings.find(item => item.id === "temperature")!;
   const oxygen = air.readings.find(item => item.id === "oxygen")!;
   const carbonDioxide = air.readings.find(item => item.id === "carbonDioxide")!;
   const measurements = [
      { reading: oxygen, symbol: "O₂" },
      { reading: carbonDioxide, symbol: "CO₂" },
      { reading: ammonia, symbol: "NH₃" },
      { reading: temperature, symbol: "T°" },
   ].map(item => ({ ...item, level: airReadingLevel(item.reading).level }));
   const overallLevel = Math.max(...measurements.slice(0, 3).map(item => item.level));
   const overallState = airState(overallLevel);
   const reserves = [...snapshots.supplies.readings].sort((first, second) => first.value - second.value);
   return <>
      <div className="farm-operation-grid">
         <button type="button" className="farm-operation-card farm-air-summary" data-state={overallState} onClick={() => onOpenMonitor("air-quality")}>
            <span className="farm-operation-top"><span className="farm-operation-title"><Wind size={19} aria-hidden="true" />Aire del corral</span><small className="farm-operation-context">Mediciones actuales</small></span>
            <span className="farm-air-summary-body">
               <span className="farm-air-summary-art">
                  <SensorIllustration kind="air" name="Sensor de calidad del aire" />
                  <strong className="farm-air-summary-state">{airStateLabels[overallState]}</strong>
                  <AirMeter level={overallLevel} />
               </span>
               <span className="farm-air-measurements" role="list" aria-label="Mediciones del ambiente">
                  {measurements.map(({ reading, symbol, level }) => {
                     const name = reading.id === "temperature" ? "Temperatura exterior" : reading.label;
                     const state = airState(level);
                     return <span role="listitem" className="farm-air-measurement" data-state={state} key={reading.id}
                        aria-label={`${name}: ${formatReading(reading.value)} ${reading.unit}. ${airStateLabels[state]}`}>
                        <span className="farm-chemical-symbol" title={name}>{reading.id === "temperature" ? <Thermometer size={17} aria-hidden="true" /> : symbol}</span>
                        <span className="farm-air-measurement-value">
                           <strong>{formatReading(reading.value)} <small>{reading.unit === "% vol" ? "%" : reading.unit}</small></strong>
                        </span>
                     </span>;
                  })}
               </span>
            </span>
         </button>
         <section className="farm-operation-card farm-reserves-overview" aria-label="Reservas de agua y alimento">
            <div className="farm-operation-top"><h3 className="farm-operation-title"><Container size={19} aria-hidden="true" />Reservas</h3><small className="farm-operation-context">Silos con menos recursos</small></div>
            <div className="farm-reserve-grid">
               {reserves.map(reading => {
                  const level = Math.max(0, Math.min(100, reading.value));
                  const kind = reading.id === "water" ? "water" : "corn";
                  return <button type="button" key={reading.id} className="farm-reserve" data-kind={kind}
                     style={{ "--reserve-level": `${level}%`, "--reserve-fill-offset": `${51 * (1 - level / 100)}px` } as CSSProperties}
                     onClick={() => onOpenMonitor("supplies")} aria-label={`${reading.label}: ${formatReading(reading.value)}%. Abrir suministros`}>
                     <OverviewSculpture kind={kind} />
                     <span className="farm-reserve-label">{reading.label}<ArrowUpRight size={13} aria-hidden="true" /></span>
                     <span className="farm-reserve-value">{formatReading(reading.value)}<small>%</small></span>
                     <span className="farm-reserve-track" aria-hidden="true"><span /></span>
                  </button>;
               })}
            </div>
         </section>
         <section className="farm-operation-card farm-forecast" aria-label="Pronóstico">
            <div className="farm-operation-top"><h3><CloudSun size={19} aria-hidden="true" />Próximas horas</h3><small className="farm-operation-context">Temperatura y probabilidad de lluvia</small></div>
            <div className="farm-forecast-hours">{dashboard.simulation.forecast.map(item => {
               const forecastHour = (hour + item.afterHours) % 24;
               const displayHour = Math.floor(forecastHour);
               const forecastTemperature = formatReading(temperature.value + item.temperatureOffset);
               return <button type="button" key={item.afterHours} onClick={() => onOpenMonitor("storm")} aria-label={`Pronóstico a las ${displayHour} horas: ${WEATHER_SETTINGS[item.condition].label}, ${forecastTemperature} grados, ${item.rainChance}% de probabilidad de lluvia`}>
                  <span>{displayHour} h</span><WeatherIllustration hour={forecastHour} weather={item.condition} />
                  <strong>{forecastTemperature}°</strong><small>{item.rainChance}% lluvia</small>
               </button>;
            })}</div>
         </section>
      </div>
      <div className="farm-overview-footnote"><time>{formatSampleTime(snapshots[active].sampleMinute)}</time><button type="button" onClick={onOpenReports}>Ver tendencias <ArrowUpRight size={12} aria-hidden="true" /></button></div>
         <div className="farm-stack farm-overview-links" role="group" aria-label="Alertas rápidas">
            {recent.map(alert => <button type="button" className="farm-link-card" key={alert.id} data-severity={alert.severity} onClick={() => onOpenAlert(alert)}>
               <span className="farm-icon-tile">{alert.severity === "info" ? <Bell size={17} aria-hidden="true" /> : <TriangleAlert size={17} aria-hidden="true" />}</span>
               <span><strong>{alert.title}</strong><small>{alert.active ? "Condición activa" : "Actividad reciente"} · {formatSampleTime(alert.minute)}</small></span>
               <ChevronRight size={16} aria-hidden="true" />
            </button>)}
         </div>
   </>;
}

function OverviewSculpture({ kind }: { kind: "water" | "corn" }) {
   const id = useId();
   const paint = (name: string) => `url(#${id}-${name})`;
   const body = "M50 43v51c0 20 80 20 80 0V43Z";
   return <svg className="farm-overview-sculpture" data-kind={kind} viewBox="0 0 180 140" fill="none" aria-hidden="true">
      <defs>
         <clipPath id={id + "-interior"}><path d={body} /></clipPath>
         <linearGradient id={id + "-body"} x1="35" y1="40" x2="140" y2="100" gradientUnits="userSpaceOnUse"><stop stopColor="#b6c8c2" /><stop offset=".32" stopColor="#657b73" /><stop offset=".68" stopColor="#364e46" /><stop offset="1" stopColor="#182d26" /></linearGradient>
         <linearGradient id={id + "-top"} x1="50" y1="25" x2="120" y2="65" gradientUnits="userSpaceOnUse"><stop stopColor="#d7e0dc" /><stop offset="1" stopColor="#5b7369" /></linearGradient>
         <linearGradient id={id + "-fill"} x1="50" y1="60" x2="132" y2="100" gradientUnits="userSpaceOnUse"><stop stopColor={kind === "corn" ? "#e5c581" : "#8bc9c0"} /><stop offset="1" stopColor={kind === "corn" ? "#80622f" : "#2c726a"} /></linearGradient>
         <radialGradient id={id + "-shadow"}><stop stopColor="#000" stopOpacity=".45" /><stop offset="1" stopColor="#000" stopOpacity="0" /></radialGradient>
      </defs>
      <ellipse cx="94" cy="122" rx="68" ry="14" fill={paint("shadow")} />
         <path d="M59 99v21m63-21v21" stroke="#4e645b" strokeWidth="5" strokeLinecap="round" />
         <path d={body} fill={paint("body")} />
         <g clipPath={paint("interior")}>
            <path className="farm-silo-fill" d="M50 43c0 20 80 20 80 0v78H50Z" fill={paint("fill")} opacity=".88" />
         </g>
         <path d={body} stroke="#b0c3b9" strokeOpacity=".4" />
         <ellipse cx="90" cy="43" rx="40" ry="15" fill={paint("top")} />
         {kind === "corn" ? <path d="m50 43 40-26 40 26c-16 17-63 17-80 0Z" fill={paint("top")} stroke="#bdc8b9" strokeOpacity=".45" /> : <ellipse cx="90" cy="40" rx="16" ry="6" fill="#536e63" stroke="#b3c9bf" />}
         <path d="M59 57v35" stroke="#e4ede7" strokeOpacity=".23" strokeWidth="4" strokeLinecap="round" />
         <path d="M119 59v33" stroke="#101e18" strokeOpacity=".5" strokeWidth="3" />
         <path d="M87 72v22m6-22v22" stroke="#e2ede6" strokeOpacity=".6" />
         <path d="M75 105c10 3 24 3 35 0" stroke="#b4cdc1" strokeOpacity=".4" />
   </svg>;
}
