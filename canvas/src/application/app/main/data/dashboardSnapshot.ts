import { dashboard, type DashboardScenario, type DeviceKind, type MetricId, type WeatherCondition, type WindCondition } from "../config/dashboard";

export interface FarmDevice { id: string; kind: DeviceKind; name: string }

export interface DashboardTelemetry {
   weather: WeatherCondition;
   wind: WindCondition;
   deviceCount?: number;
   thermal: "off" | "scanning" | "result";
   carried: boolean;
   rescued: boolean;
   supply: { water: number; corn: number };
   ventilation?: { ammonia: number; threshold: number; mode: "manual" | "automatic" | "idle" };
}

const { simulation, farm, initial } = dashboard;
const numberFormat = new Intl.NumberFormat(initial.locale, { maximumFractionDigits: 3 });
const timeFormat = new Intl.DateTimeFormat(initial.locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" });
export const formatReading = (value: number) => numberFormat.format(value);
export const formatSampleTime = (minute: number) => timeFormat.format(minute * 60_000);
export function formatHistoryTime(minute: number) {
   const days = Math.floor(minute / 1440);
   const time = formatSampleTime(minute);
   return days < 0 ? `−${Math.abs(days)} d · ${time}` : time;
}

export function readingUnit(reading: DashboardReading) {
   return reading.total === undefined ? reading.unit : `de ${reading.total} ${reading.unit}`;
}

export function dashboardSnapshot(scenario: DashboardScenario, step: string, telemetry: DashboardTelemetry) {
   const weather = simulation.weather[telemetry.weather];
   const [wind, gusts] = simulation.wind[telemetry.wind];
   const ammonia = telemetry.ventilation?.ammonia ?? simulation.air.ammonia;
   const threshold = telemetry.ventilation?.threshold ?? simulation.air.threshold;
   const values: Record<MetricId, number> = {
      ...simulation.network, ...simulation.production, ...telemetry.supply, wind, gusts, ammonia,
      online: telemetry.deviceCount ?? simulation.network.online,
      temperature: weather.temperature, humidity: weather.humidity, rain: weather.rain, particles: simulation.air.particles,
      oxygen: simulation.air.oxygen, carbonDioxide: simulation.air.carbonDioxide, carbonMonoxide: simulation.air.carbonMonoxide,
      airSpeed: simulation.air.airSpeed[telemetry.ventilation?.mode ?? "off"],
      birds: telemetry.rescued ? farm.flockSize : farm.flockSize - 1,
   };
   const lowSupplies = Math.min(values.water, values.corn) < simulation.supplyWarningPercent;
   const refilling = step === "respond" && Math.min(values.water, values.corn) < 100;
   const summaries = {
      system: {
         status: step === "connected-apps" ? "Lecturas disponibles en la app" : "Red operativa",
         detail: "Los sensores envían lecturas al punto de acceso de la granja.",
         alert: undefined,
      },
      supplies: {
         status: refilling ? "Reposición en curso" : lowSupplies ? "Reservas bajas" : "Niveles recuperados",
         detail: "Niveles medidos en el tanque de agua y el silo de maíz.",
         alert: lowSupplies ? "Faltan suministros" : undefined,
      },
      storm: {
         status: weather.label,
         detail: step === "respond" ? "Protocolo de refugio activo" : "Pronóstico · Tormenta probable en la próxima hora",
         alert: step === "respond" ? "Tormenta en curso" : "Aviso de tormenta",
      },
      "air-quality": {
         status: {
            manual: "Ventilación activa · manual",
            automatic: "Ventilación activa · automática",
            idle: "Ventilación en espera · automática",
            off: "Ventilación apagada",
         }[telemetry.ventilation?.mode ?? "off"],
         detail: `Umbral de la simulación · ${formatReading(threshold)} ppm`,
         alert: ammonia >= threshold ? "Amoníaco elevado" : undefined,
      },
      entities: {
         status: telemetry.rescued ? "Todas las aves en el corral" : telemetry.carried ? "Traslado al corral"
            : telemetry.thermal === "scanning" ? "Escaneo infrarrojo en curso"
            : telemetry.thermal === "result" ? "Ave localizada fuera del refugio" : "Cámara disponible",
         detail: telemetry.rescued ? "Recuento confirmado por la simulación." : "Control de presencia en el refugio.",
         alert: telemetry.rescued ? undefined : "Un ave fuera del refugio",
      },
   };
   const setup = dashboard.scenarios[scenario];
   const readings = setup.metrics.map(id => ({
      id, value: values[id], ...dashboard.sensors[id],
      total: id === "birds" ? farm.flockSize : id === "online" ? values.online : undefined,
      baseline: id === "online" && telemetry.deviceCount !== undefined ? dashboard.sensors[id].baseline.map(value => Math.min(value, values.online)) : dashboard.sensors[id].baseline,
      threshold: id === "ammonia" ? threshold : id === "corn" || id === "water" ? simulation.supplyWarningPercent : undefined,
   }));
   return { ...setup, ...summaries[scenario], readings, sampleMinute: initial.clockMinute };
}

export type DashboardSnapshot = ReturnType<typeof dashboardSnapshot>;
export type DashboardReading = DashboardSnapshot["readings"][number];

const reference = simulation.reference;
const referenceTelemetry: DashboardTelemetry = {
   weather: reference.weather, wind: reference.wind, supply: { water: reference.water, corn: reference.corn },
   thermal: "off", carried: false, rescued: true,
   ventilation: { ammonia: reference.ammonia, threshold: simulation.air.threshold, mode: "idle" },
};
export const dashboardScenarios = Object.keys(dashboard.scenarios) as DashboardScenario[];
const referenceSnapshots = Object.fromEntries(dashboardScenarios.map(scenario => {
   const snapshot = dashboardSnapshot(scenario, "", referenceTelemetry);
   return [scenario, { ...snapshot, alert: undefined, detail: "Lecturas de referencia del turno simulado." }];
})) as Record<DashboardScenario, DashboardSnapshot>;

export function farmSnapshots(active: DashboardScenario, snapshot: DashboardSnapshot, weather?: DashboardSnapshot) {
   return { ...referenceSnapshots, ...(weather ? { storm: weather } : {}), [active]: snapshot };
}

export function farmAlerts(scenario: DashboardScenario, snapshot: DashboardSnapshot) {
   const current = snapshot.alert ? [{
      id: `active:${scenario}:${snapshot.alert}`, title: snapshot.alert, detail: dashboard.alerts.current[scenario],
      scenario, severity: "warning" as const, minute: snapshot.sampleMinute, seen: false, active: true,
   }] : [];
   return [...current, ...dashboard.alerts.history.map(alert => ({ ...alert, active: false }))];
}

export type FarmAlert = ReturnType<typeof farmAlerts>[number];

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
