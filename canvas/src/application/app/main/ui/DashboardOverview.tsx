import type { CSSProperties } from "react";
import { ArrowUpRight, Bell, ChevronRight, CloudSun, Container, Fence, Thermometer, TriangleAlert } from "lucide-react";
import { dashboard, type DashboardScenario } from "../config/dashboard";
import { airReadingLevel, airState, airStateLabels, formatReading, formatSampleTime, reserveState, type FarmAlert, type ForecastPeriod, type farmSnapshots } from "../data/dashboardSnapshot";
import { WeatherIllustration } from "@/application/canvas/ui/EnvironmentWeatherCard";
import AirMeter from "./AirMeter";
import CorralIllustration from "./CorralIllustration";
import { metricIcons } from "./dashboardIcons";
import LiveValue from "./LiveValue";
import SiloIllustration from "./SiloIllustration";

const cardIconSize = 15.2;

interface DashboardOverviewProps {
   active: DashboardScenario;
   snapshots: ReturnType<typeof farmSnapshots>;
   recent: FarmAlert[];
   onOpenMonitor: (scenario: DashboardScenario) => void;
   onOpenAlert: (alert: FarmAlert) => void;
   onOpenReports: () => void;
   forecast?: ForecastPeriod[];
}

export default function DashboardOverview({ active, snapshots, recent, onOpenMonitor, onOpenAlert, onOpenReports, forecast }: DashboardOverviewProps) {
   const air = snapshots["air-quality"];
   const ammonia = air.readings.find(item => item.id === "ammonia")!;
   const temperature = air.readings.find(item => item.id === "indoorTemperature")!;
   const outdoorTemperature = snapshots.storm.readings.find(item => item.id === "temperature")!;
   const clockMinute = snapshots[active].sampleMinute;
   const currentTime = formatSampleTime(clockMinute);
   const periods = forecast ?? dashboard.simulation.forecast.map(item => ({
      minute: clockMinute + Math.round(item.afterHours * 60), condition: item.condition, rainChance: item.rainChance,
      temperature: outdoorTemperature.value + item.temperatureOffset,
   }));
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
   const reserves = [...snapshots.supplies.readings]
      .sort((first, second) => first.value - second.value)
      .filter((reading, index, sorted) => sorted.findIndex(item => item.id === reading.id) === index);
   return <>
      <div className="farm-operation-grid">
         <button type="button" className="farm-operation-card farm-air-summary" data-tour-target="overview-air" data-tour-click="true" data-state={overallState} onClick={() => onOpenMonitor("air-quality")}>
            <ArrowUpRight className="farm-operation-arrow" size={15} aria-hidden="true" />
            <span className="farm-operation-top"><span className="farm-operation-title"><Fence size={cardIconSize} aria-hidden="true" />{air.title}</span><small className="farm-operation-context">{dashboard.corrals[0].name}</small></span>
            <span className="farm-air-summary-body">
               <span className="farm-air-summary-art">
                  <CorralIllustration />
                  <strong className="farm-air-summary-state"><LiveValue value={airStateLabels[overallState]} /></strong>
                  <AirMeter level={overallLevel} />
               </span>
               <span className="farm-air-measurements" role="list" aria-label="Mediciones del ambiente">
                  {measurements.map(({ reading, symbol, level }) => {
                     const name = reading.label;
                     const state = airState(level);
                     return <span role="listitem" className="farm-air-measurement" data-state={state} key={reading.id}
                        data-tour-target={reading.id === "ammonia" || reading.id === "indoorTemperature" ? "overview-air-affected" : undefined}
                        aria-label={`${name}: ${formatReading(reading.value)} ${reading.unit}. ${airStateLabels[state]}`}>
                        <span className="farm-chemical-symbol" title={name}>{reading.id === "indoorTemperature" ? <Thermometer size={17} aria-hidden="true" /> : symbol}</span>
                        <span className="farm-air-measurement-value">
                           <strong><LiveValue value={reading.value} /> <small>{reading.unit === "% vol" ? "%" : reading.unit}</small></strong>
                        </span>
                     </span>;
                  })}
               </span>
            </span>
         </button>
         <button type="button" className="farm-operation-card farm-reserves-overview" data-tour-target="overview-reserves" data-tour-click="true" onClick={() => onOpenMonitor("supplies")}>
            <ArrowUpRight className="farm-operation-arrow" size={15} aria-hidden="true" />
            <span className="farm-operation-top"><span className="farm-operation-title"><Container size={cardIconSize} aria-hidden="true" />Reservas</span><small className="farm-operation-context">Silos con menos recursos</small></span>
            <span className="farm-reserve-grid">
               {reserves.map(reading => {
                  const level = Math.max(0, Math.min(100, reading.value));
                  const kind = reading.id === "water" ? "water" : "corn";
                  const ReserveIcon = metricIcons[kind];
                  return <span key={reading.id} className="farm-reserve" data-kind={kind} data-reserve-state={reserveState(reading.value)}
                     style={{ "--reserve-level": `${level}%`, "--reserve-fill-offset": `${51 * (1 - level / 100)}px` } as CSSProperties}>
                     <SiloIllustration kind={kind} />
                     <span className="farm-reserve-readout" data-tour-target="overview-low-reserves">
                        <span className="farm-reserve-title">
                           <ReserveIcon size={14} aria-hidden="true" />
                           <span className="sr-only">{reading.label}: </span>
                           <small>{reading.silo?.name ?? reading.label}</small>
                        </span>
                        <span className="farm-reserve-value"><LiveValue value={reading.value} /><small>%</small></span>
                        <span className="farm-reserve-track" aria-hidden="true"><span /></span>
                     </span>
                  </span>;
               })}
            </span>
         </button>
         <button type="button" className="farm-operation-card farm-forecast" data-tour-target="overview-forecast" data-tour-click="true" onClick={() => onOpenMonitor("storm")}>
            <ArrowUpRight className="farm-operation-arrow" size={15} aria-hidden="true" />
            <span className="farm-operation-top"><span className="farm-operation-title"><CloudSun size={cardIconSize} aria-hidden="true" />Próximas horas</span><small className="farm-operation-context">Temperatura y probabilidad de lluvia</small></span>
            <span className="farm-forecast-hours" data-tour-target="forecast-periods">{periods.map((item, index) => {
               const time = formatSampleTime(item.minute);
               const { label, hailIntensity } = dashboard.simulation.weather[item.condition];
               return <span className="farm-forecast-hour" key={index} data-hail={hailIntensity > 0}>
                  <time dateTime={time}>{time}</time><WeatherIllustration hour={(item.minute % 1440) / 60} weather={item.condition} />
                  <strong><LiveValue value={item.temperature} />°</strong>
                  <span className="farm-forecast-outlook"><span>
                     {item.condition === "hailstorm" ? "Fuertes tormentas" : item.condition === "overcast" ? "Nublado" : label}
                  </span></span>
                  <small style={{ color: `color-mix(in srgb, currentColor, #369aff ${item.rainChance}%)` }}>
                     {item.rainChance}% lluvia
                  </small>
               </span>;
            })}</span>
         </button>
      </div>
      <div className="farm-overview-footnote"><time dateTime={currentTime}>{currentTime}</time><button type="button" onClick={onOpenReports}>Ver tendencias <ArrowUpRight size={12} aria-hidden="true" /></button></div>
         <div className="farm-stack farm-overview-links" role="group" aria-label="Alertas rápidas">
            {recent.map(alert => <button type="button" className="farm-link-card" key={alert.id} data-severity={alert.severity} onClick={() => onOpenAlert(alert)}>
               <span className="farm-icon-tile">{alert.severity === "info" ? <Bell size={17} aria-hidden="true" /> : <TriangleAlert size={17} aria-hidden="true" />}</span>
               <span><strong>{alert.title}</strong><small><LiveValue value={alert.active ? "Condición activa" : "Actividad reciente"} /> · {formatSampleTime(alert.minute)}</small></span>
               <ChevronRight size={16} aria-hidden="true" />
            </button>)}
         </div>
   </>;
}
