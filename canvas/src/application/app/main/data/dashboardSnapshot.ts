import { dashboard, type DashboardScenario, type DeviceKind, type MetricId, type WeatherCondition, type WindCondition } from "../config/dashboard";
import { defaultAlertThresholds, type AlertThresholds } from "./farmControls";
import { sampleSensor, type SensorSample } from "./sensorSampling";

const alertZones: Partial<Record<DashboardScenario, string>> = {
   supplies: "Jardín", "air-quality": dashboard.corrals[0].name, entities: dashboard.corrals[0].name,
};

export function alertTitle(title: string, scenario: DashboardScenario) {
   const zone = alertZones[scenario];
   return zone ? title + " - " + zone : title;
}

const airAlertTitle = "Aire en malas condiciones";
const indoorHeat = { warning: 28, critical: 30 };

export interface FarmDevice { id: string; sceneId: string; kind: DeviceKind; name: string; area?: string; offline?: boolean }

export function farmDeviceId(sceneId: string) {
   let hash = 2166136261;
   for (const char of sceneId) hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619);
   return (hash >>> 0).toString(16).padStart(8, "0");
}

interface SupplySilo {
   id: string;
   name: string;
   kind: "water" | "corn";
   value: number;
   baseline: number[];
   capacity?: number;
   important?: boolean;
}

export interface DashboardTelemetry {
   sample?: SensorSample;
   clockMinute?: number;
   airClimate?: ReturnType<typeof airScenarioClimate>;
   weather: WeatherCondition;
   wind: WindCondition;
   deviceCount?: number;
   thermal: "off" | "scanning" | "result";
   carried: boolean;
   rescued: boolean;
   supply: { water: number; corn: number };
   silos?: SupplySilo[];
   ventilation?: { ammonia: number; threshold: number; mode: "off" | "manual" | "automatic" | "idle" };
}

const { simulation, farm, initial } = dashboard;

/** Authored demo readings; outdoor conditions change immediately in stage two. */
export function airScenarioClimate(step: string, elapsed = 0) {
   const { detect, respond } = simulation.air.climate;
   if (step !== "respond") return { ...detect };
   const progress = Math.max(0, Math.min(1, elapsed / simulation.air.coolingSeconds));
   const interpolate = (from: number, to: number) => Math.round((from + (to - from) * progress) * 10) / 10;
   return {
      ...respond,
      particles: interpolate(detect.particles, respond.particles),
      carbonMonoxide: interpolate(detect.carbonMonoxide, respond.carbonMonoxide),
      indoorTemperature: interpolate(detect.indoorTemperature, respond.indoorTemperature),
      indoorHumidity: interpolate(detect.indoorHumidity, respond.indoorHumidity),
      indoorFeelsLike: interpolate(detect.indoorFeelsLike, respond.indoorFeelsLike),
   };
}
const sampleSilos: SupplySilo[] = [
   { id: "garden-water", name: "Silo del corral", kind: "water", value: 84, baseline: [93, 92, 90, 88, 86], capacity: 100 },
   { id: "shed-feed", name: "Silo del galpón", kind: "corn", value: 79, baseline: [93, 91, 87, 84, 82], capacity: 25 },
   { id: "backup-feed", name: "Silo de respaldo", kind: "corn", value: 92, baseline: [100, 99, 97, 96, 94], capacity: 25 },
];

function supplySilos(telemetry: DashboardTelemetry): SupplySilo[] {
   if (telemetry.silos?.length) return telemetry.silos;
   return [
      { id: "yard-water", name: "Silo del jardín", kind: "water", value: telemetry.supply.water, baseline: dashboard.sensors.water.baseline, capacity: 200, important: true },
      { id: "main-feed", name: "Silo del jardín", kind: "corn", value: telemetry.supply.corn, baseline: dashboard.sensors.corn.baseline, capacity: 50, important: true },
      ...sampleSilos,
   ];
}

const belowReserve = (silo: SupplySilo, thresholds: AlertThresholds) => silo.value < thresholds[silo.kind];
const numberFormat = new Intl.NumberFormat(initial.locale, { maximumFractionDigits: 3 });
const timeFormat = new Intl.DateTimeFormat(initial.locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" });
export const formatReading = (value: number) => numberFormat.format(value);
export const formatSampleTime = (minute: number) => timeFormat.format(minute * 60_000);
export type ForecastPeriod = { minute: number; condition: WeatherCondition; temperature: number; rainChance: number };
export function formatHistoryTime(minute: number) {
   const days = Math.floor(minute / 1440);
   const time = formatSampleTime(minute);
   return days < 0 ? `−${Math.abs(days)} d · ${time}` : time;
}

export function dashboardSnapshot(scenario: DashboardScenario, step: string, telemetry: DashboardTelemetry, thresholds: AlertThresholds = defaultAlertThresholds) {
   const weather = simulation.weather[telemetry.weather];
   const weatherAlert = {
      clear: undefined,
      overcast: undefined,
      drizzle: "Llovizna en curso",
      rainy: "Lluvia en curso",
      hail: "Caída de granizo",
      hailstorm: "Tormenta fuerte con granizo en curso",
   }[telemetry.weather] ?? (telemetry.wind === "gale" ? "Ráfagas fuertes" : undefined);
   const [wind, gusts] = simulation.wind[telemetry.wind];
   const ammonia = telemetry.ventilation?.ammonia ?? simulation.air.ammonia;
   const threshold = telemetry.ventilation?.threshold ?? simulation.air.threshold;
   const values: Record<MetricId, number> = {
      ...simulation.air.climate.reference,
      ...simulation.network, ...simulation.production, ...telemetry.supply, wind, gusts, ammonia,
      online: telemetry.deviceCount ?? simulation.network.online,
      temperature: weather.temperature, humidity: weather.humidity, feelsLike: weather.temperature, rain: weather.rain,
      oxygen: simulation.air.oxygen, carbonDioxide: simulation.air.carbonDioxide,
      birds: telemetry.rescued ? farm.flockSize : farm.flockSize - 1,
      ...telemetry.airClimate,
   };
   const silos = supplySilos(telemetry);
   const lowSupplies = silos.some(silo => belowReserve(silo, thresholds));
   const refilling = step === "respond" && (telemetry.silos?.length
      ? silos.some(silo => silo.value < 100)
      : Math.min(values.water, values.corn) < 100);
   const summaries = {
      system: {
         status: step === "connected-apps" ? "Lecturas disponibles en la app" : "Red operativa",
         detail: "Los sensores envían lecturas al punto de acceso de la granja.",
         alert: undefined,
      },
      supplies: {
         status: refilling ? "Reposición en curso" : lowSupplies ? "Reservas bajas" : "Niveles recuperados",
         detail: "Niveles de los silos de agua y alimento.",
         alert: lowSupplies ? alertTitle("Faltan suministros", scenario) : undefined,
      },
      storm: {
         status: weather.label,
         detail: step === "respond" ? "Protocolo de refugio activo" : "Pronóstico · Tormenta probable en la próxima hora",
         alert: weatherAlert,
      },
      "air-quality": {
         status: {
            manual: "Ventilación activa · manual",
            automatic: "Ventilación activa · automática",
            idle: "Ventilación en espera · automática",
            off: "Ventilación apagada",
         }[telemetry.ventilation?.mode ?? "off"],
         detail: `Encendido automático de ventilación · ${formatReading(threshold)} ppm`,
         alert: ammonia >= thresholds.ammonia ? alertTitle(airAlertTitle, scenario) : undefined,
      },
      entities: {
         status: telemetry.rescued ? "Todas las aves en el corral" : telemetry.carried ? "Traslado al corral"
            : telemetry.thermal === "scanning" ? "Escaneo infrarrojo en curso"
            : telemetry.thermal === "result" ? "Ave localizada fuera del refugio" : "Cámara disponible",
         detail: "Control de presencia en el refugio.",
         alert: undefined,
      },
   };
   const setup = dashboard.scenarios[scenario];
   const readings = setup.metrics.map((id): SensorReading => ({
      id, value: sampleSensor(id, values[id], telemetry.sample), ...dashboard.sensors[id],
      total: id === "birds" ? farm.flockSize : id === "online" ? values.online : undefined,
      baseline: id === "online" && telemetry.deviceCount !== undefined ? dashboard.sensors[id].baseline.map(value => Math.min(value, values.online)) : dashboard.sensors[id].baseline,
      threshold: id === "ammonia" ? thresholds.ammonia : id === "corn" || id === "water" ? thresholds[id] : undefined,
   }));
   const supplyReadings: SensorReading[] = scenario === "supplies" ? silos.map(silo => ({
      id: silo.kind, ...dashboard.sensors[silo.kind],
      silo: { id: silo.id, name: silo.name, capacity: silo.capacity, important: silo.important ?? false },
      value: sampleSensor(silo.kind, silo.value, telemetry.sample, silo.id), baseline: silo.baseline, threshold: thresholds[silo.kind],
   })) : readings;
   return {
      ...setup, ...summaries[scenario], readings: supplyReadings, sampleMinute: telemetry.clockMinute ?? initial.clockMinute,
      precipitation: { rain: weather.rainIntensity, hail: weather.hailIntensity },
   };
}

interface SensorReading {
   id: MetricId;
   label: string;
   unit: string;
   value: number;
   baseline: number[];
   threshold?: number;
   total?: number;
   silo?: { id: string; name: string; capacity?: number; important: boolean };
}

export type DashboardSnapshot = ReturnType<typeof dashboardSnapshot>;
export type DashboardReading = DashboardSnapshot["readings"][number];

export function reserveState(percent: number) {
   return percent <= 15 ? "critical" : percent < 40 ? "warning" : "normal";
}

export type AirState = "normal" | "warning" | "critical";
export const airStateLabels: Record<AirState, string> = { normal: "Normal", warning: "Alerta", critical: "Crítico" };

export function airState(level: number): AirState {
   return level >= 67 ? "critical" : level >= 33 ? "warning" : "normal";
}

/** Align configured warning and critical limits to the colored track boundaries. */
function airRisk(value: number, warning: number, critical: number) {
   return 33 + (value - warning) * 34 / (critical - warning);
}

export function airReadingLevel(reading: DashboardReading): { level: number; banded: boolean } {
   const { oxygen, carbonDioxide, ammoniaCriticalMultiplier, temperature } = simulation.overviewAirBands;
   const { value, id } = reading;
   switch (id) {
      case "indoorTemperature":
         return { level: airRisk(value, indoorHeat.warning, indoorHeat.critical), banded: true };
      case "indoorHumidity":
      case "humidity":
         return { level: airRisk(value, 60, 80), banded: true };
      case "indoorFeelsLike":
         return { level: airRisk(value, 28, 35), banded: true };
      case "oxygen":
         return { level: airRisk(-value, -oxygen.warningBelow, -oxygen.criticalBelow), banded: true };
      case "carbonDioxide":
         return { level: airRisk(value, carbonDioxide.warningAt, carbonDioxide.criticalAt), banded: true };
      case "ammonia": {
         const threshold = reading.threshold ?? defaultAlertThresholds.ammonia;
         return { level: airRisk(value, threshold, threshold * ammoniaCriticalMultiplier), banded: true };
      }
      case "temperature": {
         const midpoint = (temperature.warningBelow + temperature.warningAbove) / 2;
         const level = value < midpoint ? airRisk(-value, -temperature.warningBelow, -temperature.criticalBelow)
            : airRisk(value, temperature.warningAbove, temperature.criticalAbove);
         return { level, banded: true };
      }
      default: {
         const min = Math.min(...reading.baseline);
         const max = Math.max(...reading.baseline);
         return { level: 50 + (value - (min + max) / 2) * 60 / (max - min || 1), banded: false };
      }
   }
}

const reference = simulation.reference;
const referenceTelemetry: DashboardTelemetry = {
   weather: reference.weather, wind: reference.wind, supply: { water: reference.water, corn: reference.corn },
   thermal: "off", carried: false, rescued: true,
   ventilation: { ammonia: reference.ammonia, threshold: simulation.air.threshold, mode: "idle" },
};
export const dashboardScenarios = Object.keys(dashboard.scenarios) as DashboardScenario[];
const referenceSnapshots = Object.fromEntries(dashboardScenarios.map(scenario => {
   const snapshot = dashboardSnapshot(scenario, "", referenceTelemetry);
   return [scenario, { ...snapshot, alert: undefined, detail: "" }];
})) as Record<DashboardScenario, DashboardSnapshot>;

export function farmSnapshots(active: DashboardScenario, snapshot: DashboardSnapshot, weather?: DashboardSnapshot, thresholds: AlertThresholds = defaultAlertThresholds, sample?: SensorSample) {
   const sampledReferences = sample ? Object.fromEntries(dashboardScenarios.map(area => [area, {
      ...referenceSnapshots[area], readings: referenceSnapshots[area].readings.map(reading => ({
         ...reading, value: sampleSensor(reading.id, reading.value, sample, reading.silo?.id ?? reading.id),
      })),
   }])) as typeof referenceSnapshots : referenceSnapshots;
   const snapshots = { ...sampledReferences, ...(weather ? { storm: weather } : {}), [active]: snapshot };
   const outdoor = snapshots.storm.readings.find(reading => reading.id === "temperature")?.value;
   for (const area of dashboardScenarios) {
      snapshots[area] = { ...snapshots[area], sampleMinute: snapshot.sampleMinute };
   }
   for (const area of ["supplies", "air-quality"] as const) {
      snapshots[area] = { ...snapshots[area], readings: snapshots[area].readings.map(reading => ({
         ...reading,
         value: active !== "air-quality" && outdoor !== undefined && (reading.id === "indoorTemperature" || reading.id === "indoorFeelsLike")
            ? sampleSensor(reading.id, Number((outdoor + 2).toFixed(1)), sample) : reading.value,
         threshold: reading.id === "water" || reading.id === "corn" ? thresholds[reading.id]
            : reading.id === "ammonia" ? thresholds.ammonia : reading.threshold,
      })) };
   }
   return snapshots;
}

export type FarmAlert = (typeof dashboard.alerts.history)[number] & { active: boolean; conditionId?: string; resolved?: boolean; recordedAt?: number };

/** Only direct measurements in the relevant scenario can confirm automatic recovery. */
export function recoveredAlertScenarios(scenario: DashboardScenario, telemetry: DashboardTelemetry, thresholds: AlertThresholds = defaultAlertThresholds): DashboardScenario[] {
   if (scenario === "supplies" && supplySilos(telemetry).every(silo =>
      Number.isFinite(silo.value) && silo.value >= thresholds[silo.kind])) return ["supplies"];
   const air = telemetry.ventilation;
   if (scenario === "air-quality" && air && Number.isFinite(air.ammonia) && Number.isFinite(air.threshold) &&
      air.ammonia >= 0 && air.threshold > 0 && air.ammonia < thresholds.ammonia) return ["air-quality"];
   return [];
}

/** Stable condition IDs allow the dashboard to notify once per occurrence, including recurrences. */
export function farmAlerts(scenario: DashboardScenario, snapshot: DashboardSnapshot, telemetry: DashboardTelemetry, step: string, thresholds: AlertThresholds = defaultAlertThresholds): FarmAlert[] {
   const events: FarmAlert[] = [];
   const add = (id: string, title: string, severity: FarmAlert["severity"], category: DashboardScenario = scenario, detail = dashboard.alerts.current[category]) => {
      events.push({ id, title: alertTitle(title, category), detail, scenario: category, severity, minute: snapshot.sampleMinute, seen: false, active: true });
   };
   const storm = telemetry.weather === "hail" || telemetry.weather === "hailstorm";
   if (storm) add("weather:hail", "Tormenta con granizo en curso", "critical", "storm");
   else if (telemetry.weather === "rainy") add("weather:rain", "Tormenta en curso", "warning", "storm");
   else if (scenario === "storm") add("weather:forecast", "Tormenta prevista en la próxima hora", "warning", "storm");
   else if (telemetry.weather === "drizzle") add("weather:drizzle", "Lluvia leve en la granja", "info", "storm");
   if (telemetry.wind === "gale") add("weather:wind", "Ráfagas fuertes en la granja", "warning", "storm");
   if (scenario === "supplies") {
      const silos = supplySilos(telemetry);
      if (silos.some(silo => silo.value <= 0)) add("supplies:empty", "Suministros agotados", "critical");
      else if (silos.some(silo => belowReserve(silo, thresholds))) add("supplies:low", "Reservas de suministros bajas", "warning");
      else add("supplies:ready", "Suministros recuperados", "info");
   }
   const temperature = telemetry.airClimate?.indoorTemperature ?? snapshot.readings.find(reading => reading.id === "indoorTemperature")?.value;
   if (scenario === "air-quality" && temperature !== undefined && temperature >= indoorHeat.warning) {
      add("air:temperature", "Temperatura elevada", temperature >= indoorHeat.critical ? "critical" : "warning",
         "air-quality", "Revisá la temperatura interior y la ventilación del corral.");
   }
   const ventilation = telemetry.ventilation;
   if (ventilation) {
      if (ventilation.ammonia >= thresholds.ammonia) add("air:high", airAlertTitle, ventilation.ammonia >= thresholds.ammonia * 1.5 ? "critical" : "warning", "air-quality");
      if (ventilation.mode === "manual" || ventilation.mode === "automatic") add(`air:${ventilation.mode}`, "Ventilación activada", "info", "air-quality");
   }
   if (scenario === "entities" && telemetry.carried && !telemetry.rescued) {
      add("entities:carried", "Ave en traslado al refugio", "info");
   }
   if (scenario === "system") add(`system:${step === "connected-apps" ? "connected" : "online"}`, step === "connected-apps" ? "Lecturas disponibles en la app" : "Red de sensores operativa", "info");
   return events;
}

export function readingHistory(reading: DashboardReading, minute: number, hours = initial.historyHours, baseline = reading.baseline) {
   const values = [...baseline, reading.value];
   const duration = hours * 60;
   return values.map((value, index) => ({
      minute: minute - duration + index * duration / (values.length - 1),
      value,
   }));
}

export function reportReading(metric: MetricId, snapshots: ReturnType<typeof farmSnapshots>): DashboardReading {
   const reading = Object.values(snapshots).flatMap(snapshot => snapshot.readings).find(item => item.id === metric);
   if (reading) return reading;
   const production: Partial<Record<MetricId, number>> = simulation.production;
   const sensor = dashboard.sensors[metric];
   return { id: metric, ...sensor, value: production[metric] ?? sensor.baseline[sensor.baseline.length - 1], total: undefined, threshold: undefined };
}
