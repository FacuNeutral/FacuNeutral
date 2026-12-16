import { z } from "zod";
import defaults from "./dashboard.json";

export const scenarioId = z.enum(["system", "supplies", "storm", "air-quality", "entities"]);
const metricId = z.enum(["online", "signal", "latency", "water", "corn", "temperature", "humidity", "feelsLike", "indoorTemperature", "indoorHumidity", "indoorFeelsLike", "wind", "gusts", "rain", "ammonia", "particles", "oxygen", "carbonDioxide", "carbonMonoxide", "birds", "waterUse", "feedUse", "eggs"]);
const deviceKind = z.enum(["weather", "air", "camera", "water", "corn", "ventilation", "window"]);
const theme = z.enum(["dark", "light"]);
const color = z.string().regex(/^#[\da-f]{6}$/i);
const palette = z.object({ surface: color, raised: color, line: color, text: color, muted: color, accent: color, warning: color });
const nonnegative = z.number().nonnegative();
const condition = z.enum(["clear", "overcast", "drizzle", "rainy", "hail", "hailstorm"]);
const intensity = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]);
const wind = z.enum(["off", "windy", "gale"]);
const report = z.object({ metric: metricId, week: z.array(z.number()).min(2), month: z.array(z.number()).length(6) });
const stageFocus = z.object({ page: z.enum(["overview", "monitor", "devices", "alerts"]), label: z.string() });
const corral = z.object({ id: z.string().min(1), name: z.string().min(1), image: z.string().min(1) });

const dashboardSchema = z.object({
   schemaVersion: z.literal(1),
   initial: z.object({
      scenario: scenarioId, theme, locale: z.string(),
      clockMinute: z.number().int().min(0).max(1439), historyHours: z.number().positive(), reportPeriod: z.enum(["day", "week", "month"]),
   }),
   farm: z.object({ name: z.string(), site: z.string(), flockSize: z.number().int().positive() }),
   corrals: z.tuple([corral.extend({ id: z.literal("main"), cameraThumbnail: z.string().min(1) })]).rest(corral),
   operator: z.object({ name: z.string(), initials: z.string(), role: z.string() }),
   appearance: z.object({ dark: palette, light: palette, motionMs: z.number().int().nonnegative(), dataMotionMs: z.number().int().nonnegative() }),
   sensors: z.record(metricId, z.object({ label: z.string(), unit: z.string(), baseline: z.array(z.number()).min(2) })),
   scenarios: z.record(scenarioId, z.object({ title: z.string(), zone: z.string(), metrics: z.tuple([metricId]).rest(metricId) })),
   stageFocus: z.record(scenarioId, z.record(z.string(), stageFocus)),
   overview: z.array(z.object({ scenario: scenarioId, metric: metricId, label: z.string() })).min(1),
   devices: z.object({
      signalRefreshMs: z.number().int().positive(),
      types: z.record(deviceKind, z.object({
         name: z.string(), group: z.string(), scenario: scenarioId,
         connection: z.enum(["Wi-Fi", "Ethernet"]), signal: z.number().int().optional(), delayMs: z.number().int().positive(),
      })),
   }),
   alerts: z.object({
      categories: z.record(scenarioId, z.object({ label: z.string(), enabled: z.boolean() })),
      current: z.record(scenarioId, z.string()),
      history: z.array(z.object({
         id: z.string(), title: z.string(), detail: z.string(), scenario: scenarioId,
         severity: z.enum(["critical", "warning", "info"]), minute: z.number().int().min(0).max(1439), seen: z.boolean(),
      })),
   }),
   reports: z.tuple([report]).rest(report),
   simulation: z.object({
      overviewAirBands: z.object({
         oxygen: z.object({ warningBelow: nonnegative, criticalBelow: nonnegative }).refine(bands => bands.criticalBelow < bands.warningBelow),
         carbonDioxide: z.object({ warningAt: nonnegative, criticalAt: nonnegative }).refine(bands => bands.criticalAt > bands.warningAt),
         ammoniaCriticalMultiplier: z.number().gt(1),
         temperature: z.object({ warningBelow: z.number(), criticalBelow: z.number(), warningAbove: z.number(), criticalAbove: z.number() })
            .refine(bands => bands.criticalBelow < bands.warningBelow && bands.warningBelow < bands.warningAbove && bands.warningAbove < bands.criticalAbove),
      }),
      forecast: z.array(z.object({ afterHours: z.number().positive(), temperatureOffset: z.number(), rainChance: z.number().min(0).max(100), condition })).min(1),
      network: z.object({ online: z.number().int().nonnegative(), signal: z.number(), latency: nonnegative }),
      air: z.object({
         coolingSeconds: z.number().positive(),
         climate: z.record(z.enum(["detect", "respond", "reference"]), z.object({
            indoorTemperature: z.number(), indoorHumidity: z.number().min(0).max(100), indoorFeelsLike: z.number(),
            particles: nonnegative, carbonMonoxide: nonnegative,
            temperature: z.number(), humidity: z.number().min(0).max(100), feelsLike: z.number(),
         })),
         ammonia: nonnegative, threshold: z.number().positive(),
         oxygen: nonnegative, carbonDioxide: nonnegative,
      }),
      supplyWarningPercent: z.number().min(0).max(100),
      weather: z.record(condition, z.object({
         label: z.string(), temperature: z.number(), rain: nonnegative, humidity: z.number().min(0).max(100),
         rainChance: z.number().min(0).max(100), rainIntensity: intensity, hailIntensity: intensity,
      })),
      wind: z.record(wind, z.tuple([nonnegative, nonnegative])),
      reference: z.object({
         weather: condition, wind, water: z.number().min(0).max(100), corn: z.number().min(0).max(100), ammonia: nonnegative,
      }),
      production: z.object({ waterUse: nonnegative, feedUse: nonnegative, eggs: z.number().int().nonnegative() }),
      preview: z.object({
         tickMs: z.number().int().positive(), cornRefillAt: nonnegative, waterRefillAt: nonnegative,
         refillSeconds: z.number().positive(), rescueCompleteAt: z.number().positive(),
      }),
   }),
}).refine(config => config.overview.every(card => config.scenarios[card.scenario].metrics.includes(card.metric)), {
   path: ["overview"], message: "Every overview metric must belong to its configured scenario.",
});

export type DashboardScenario = z.infer<typeof scenarioId>;
export type DeviceKind = z.infer<typeof deviceKind>;
export type MetricId = z.infer<typeof metricId>;
export type DashboardTheme = z.infer<typeof theme>;
export type WeatherCondition = z.infer<typeof condition>;
export type WindCondition = z.infer<typeof wind>;
export const dashboard = dashboardSchema.parse(defaults);
