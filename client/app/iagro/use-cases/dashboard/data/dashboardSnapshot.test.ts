import { describe, expect, it } from "vitest";
import { dashboard } from "../config/dashboard";
import { airScenarioClimate, airReadingLevel, airState, dashboardSnapshot, farmAlerts, recoveredAlertScenarios, reserveState, type DashboardTelemetry } from "./dashboardSnapshot";

const normal: DashboardTelemetry = {
   weather: "clear", wind: "off", thermal: "off", carried: false, rescued: true,
   supply: { corn: 100, water: 100 },
};

it("uses current weather for the sensor warning regardless of the story step", () => {
   expect(dashboardSnapshot("storm", "respond", normal).alert).toBeUndefined();
   expect(dashboardSnapshot("storm", "respond", { ...normal, weather: "overcast", wind: "gale" }).alert).toBe("Ráfagas fuertes");
   expect(dashboardSnapshot("storm", "detect", { ...normal, weather: "drizzle" }).alert).toBe("Llovizna en curso");
   expect(dashboardSnapshot("storm", "detect", { ...normal, weather: "hailstorm" }).alert).toBe("Tormenta fuerte con granizo en curso");
});

it("cools the corral and reduces pollutants during ventilation", () => {
   const detect = airScenarioClimate("detect", 100);
   expect(detect).toEqual({ temperature: 25.2, humidity: 48, feelsLike: 25.2, indoorTemperature: 30, indoorHumidity: 75, indoorFeelsLike: 35, particles: 68, carbonMonoxide: 2 });
   expect(airScenarioClimate("respond", dashboard.simulation.air.coolingSeconds / 2)).toMatchObject({ temperature: 26.5, humidity: 48, indoorTemperature: 28.8, indoorHumidity: 62.5, indoorFeelsLike: 30.5, particles: 49.5, carbonMonoxide: 1.5 });
   expect(airScenarioClimate("respond", 100)).toEqual(dashboard.simulation.air.climate.respond);
   const telemetry = { ...normal, airClimate: detect };
   const snapshot = dashboardSnapshot("air-quality", "detect", telemetry);
   const temperature = snapshot.readings.find(reading => reading.id === "indoorTemperature")!;
   expect(airState(airReadingLevel(temperature).level)).toBe("critical");
   expect(farmAlerts("air-quality", snapshot, telemetry, "detect")).toEqual(farmAlerts("air-quality", snapshot, normal, "detect"));
   expect(dashboardSnapshot("storm", "detect", telemetry).readings.find(reading => reading.id === "temperature")?.value).toBe(25.2);
   expect(dashboardSnapshot("storm", "detect", normal).readings.find(reading => reading.id === "temperature")?.value).toBe(dashboard.simulation.weather.clear.temperature);
   const cooled = dashboardSnapshot("air-quality", "respond", { ...normal, airClimate: airScenarioClimate("respond", 100) });
   expect(cooled.readings).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "particles", value: 31 }),
      expect.objectContaining({ id: "carbonMonoxide", value: 1 }),
   ]));
   expect(airState(airReadingLevel(cooled.readings.find(reading => reading.id === "indoorTemperature")!).level)).toBe("normal");
});

function events(scenario: Parameters<typeof dashboardSnapshot>[0], changes: Partial<DashboardTelemetry> = {}) {
   const telemetry = { ...normal, ...changes };
   return farmAlerts(scenario, dashboardSnapshot(scenario, "detect", telemetry), telemetry, "detect");
}

it("marks reserves below 40% as warning and at or below 15% as critical", () => {
   expect([40, 39.9, 15.1, 15, 0].map(reserveState)).toEqual(["normal", "warning", "warning", "critical", "critical"]);
});

it("marks indoor and outdoor humidity yellow from 60% and red from 80%", () => {
   for (const scenario of ["air-quality", "storm"] as const) {
      const reading = dashboardSnapshot(scenario, "", normal).readings.find(item => item.id === "indoorHumidity" || item.id === "humidity")!;
      expect([50, 59.9, 60, 75, 79.9, 80, 100].map(value => airState(airReadingLevel({ ...reading, value }).level)))
         .toEqual(["normal", "normal", "warning", "warning", "warning", "critical", "critical"]);
   }
});

it("marks only the two garden silos important by default", () => {
   const { readings } = dashboardSnapshot("supplies", "", normal);
   expect(readings.filter(reading => reading.silo?.important).map(reading => reading.silo?.id)).toEqual(["yard-water", "main-feed"]);
});

describe("canvas notifications", () => {
   it("applies independent saved supply thresholds to alerts, recovery and displayed readings", () => {
      const thresholds = { water: 40, corn: 20, ammonia: 25 };
      const telemetry = { ...normal, supply: { water: 35, corn: 25 } };
      const snapshot = dashboardSnapshot("supplies", "detect", telemetry, thresholds);
      expect(snapshot.alert).toBe("Faltan suministros - Jardín");
      expect(snapshot.readings.find(item => item.id === "water")?.threshold).toBe(40);
      expect(farmAlerts("supplies", snapshot, telemetry, "detect", thresholds)[0].severity).toBe("warning");
      expect(recoveredAlertScenarios("supplies", telemetry, thresholds)).toEqual([]);
      expect(recoveredAlertScenarios("supplies", { ...normal, supply: { water: 40, corn: 20 } }, thresholds)).toEqual(["supplies"]);
   });

   it("uses the notification setpoint without changing automatic fan activation", () => {
      const thresholds = { water: 15, corn: 15, ammonia: 40 };
      const telemetry = { ...normal, ventilation: { ammonia: 35, threshold: 25, mode: "automatic" as const } };
      const snapshot = dashboardSnapshot("air-quality", "respond", telemetry, thresholds);
      expect(snapshot.alert).toBeUndefined();
      expect(snapshot.detail).toContain("25 ppm");
      expect(farmAlerts("air-quality", snapshot, telemetry, "respond", thresholds).some(event => event.id === "air:high")).toBe(false);
      expect(recoveredAlertScenarios("air-quality", telemetry, thresholds)).toEqual(["air-quality"]);
      expect(farmAlerts("air-quality", snapshot, { ...telemetry, ventilation: { ...telemetry.ventilation, ammonia: 40 } }, "respond", thresholds)).toContainEqual(expect.objectContaining({ id: "air:high", severity: "warning" }));
   });
   it("confirms supply recovery only when both measured reserves reach the safe threshold", () => {
      const threshold = dashboard.simulation.supplyWarningPercent;
      expect(recoveredAlertScenarios("supplies", { ...normal, supply: { water: threshold, corn: threshold } })).toEqual(["supplies"]);
      for (const supply of [{ water: 100, corn: threshold - 1 }, { water: threshold - 1, corn: 100 }, { water: NaN, corn: 100 }]) {
         expect(recoveredAlertScenarios("supplies", { ...normal, supply })).toEqual([]);
      }
      expect(recoveredAlertScenarios("system", normal)).toEqual([]);
   });

   it("requires a valid ammonia reading below the threshold to confirm air recovery", () => {
      const ventilation = { ammonia: 24, threshold: 25, mode: "idle" as const };
      expect(recoveredAlertScenarios("air-quality", { ...normal, ventilation })).toEqual(["air-quality"]);
      expect(recoveredAlertScenarios("air-quality", normal)).toEqual([]);
      for (const changes of [{ ammonia: 25 }, { ammonia: NaN }, { ammonia: -1 }, { threshold: 0 }]) {
         expect(recoveredAlertScenarios("air-quality", { ...normal, ventilation: { ...ventilation, ...changes } })).toEqual([]);
      }
      expect(recoveredAlertScenarios("system", { ...normal, ventilation })).toEqual([]);
   });

   it("keeps weather and bird alerts subject to manual review even after conditions appear normal", () => {
      expect(recoveredAlertScenarios("storm", normal)).toEqual([]);
      expect(recoveredAlertScenarios("entities", { ...normal, rescued: true })).toEqual([]);
   });

   it("warns about the forecast and escalates actual hail, including outside the weather scenario", () => {
      expect(events("storm")[0]).toMatchObject({ severity: "warning", id: "weather:forecast", title: "Tormenta prevista en la próxima hora" });
      expect(events("system", { weather: "hailstorm" })).toContainEqual(expect.objectContaining({ scenario: "storm", severity: "critical" }));
      expect(events("system").some(event => event.scenario === "storm")).toBe(false);
   });

   it("distinguishes low, exhausted and recovered supplies without generating supply alerts in other scenarios", () => {
      expect(events("supplies", { supply: { corn: 100, water: dashboard.simulation.supplyWarningPercent / 2 } })[0].severity).toBe("warning");
      expect(events("supplies", { supply: { corn: 0, water: 100 } })[0]).toMatchObject({ severity: "critical", title: "Suministros agotados - Jardín" });
      expect(events("supplies")[0]).toMatchObject({ severity: "info", id: "supplies:ready" });
      expect(events("system", { supply: { corn: 0, water: 0 } }).some(event => event.scenario === "supplies")).toBe(false);
   });

   it("only reports transport and hail during the bird rescue sequence", () => {
      expect(events("entities", { rescued: false })).toEqual([]);
      expect(dashboardSnapshot("entities", "detect", { ...normal, rescued: false }).alert).toBeUndefined();
      expect(events("entities", { rescued: false, thermal: "scanning" })).toEqual([]);
      expect(events("entities", { rescued: false, carried: true })[0]).toMatchObject({ id: "entities:carried" });
      expect(events("entities", { rescued: false, weather: "hail" }).map(event => event.id)).toEqual(["weather:hail"]);
      expect(events("entities", { rescued: true })).toEqual([]);
   });

   it("classifies dangerous ammonia separately from the ventilation action", () => {
      expect(events("air-quality", { airClimate: airScenarioClimate("respond", 1000) }).some(event => event.id === "air:temperature")).toBe(false);
      expect(events("air-quality", { airClimate: airScenarioClimate("detect"), ventilation: { ammonia: 45, threshold: 20, mode: "automatic" } })).toEqual(expect.arrayContaining([
         expect.objectContaining({ id: "air:high", title: "Aire en malas condiciones - Corral A", severity: "critical" }),
         expect.objectContaining({ id: "air:temperature", title: "Temperatura elevada - Corral A", severity: "critical" }),
         expect.objectContaining({ id: "air:automatic", title: "Ventilación activada - Corral A", severity: "info" }),
      ]));
   });
});
