import { describe, expect, it } from "vitest";
import { dashboard } from "../config/dashboard";
import { dashboardSnapshot, farmAlerts, type DashboardTelemetry } from "./dashboardSnapshot";

const normal: DashboardTelemetry = {
   weather: "clear", wind: "off", thermal: "off", carried: false, rescued: true,
   supply: { corn: 100, water: 100 },
};

function events(scenario: Parameters<typeof dashboardSnapshot>[0], changes: Partial<DashboardTelemetry> = {}) {
   const telemetry = { ...normal, ...changes };
   return farmAlerts(scenario, dashboardSnapshot(scenario, "detect", telemetry), telemetry, "detect");
}

describe("canvas notifications", () => {
   it("warns about the forecast and escalates actual hail, including outside the weather scenario", () => {
      expect(events("storm")[0]).toMatchObject({ severity: "warning", id: "weather:forecast" });
      expect(events("system", { weather: "hailstorm" })).toContainEqual(expect.objectContaining({ scenario: "storm", severity: "critical" }));
      expect(events("system").some(event => event.scenario === "storm")).toBe(false);
   });

   it("distinguishes low, exhausted and recovered supplies without generating supply alerts in other scenarios", () => {
      expect(events("supplies", { supply: { corn: 100, water: dashboard.simulation.supplyWarningPercent / 2 } })[0].severity).toBe("warning");
      expect(events("supplies", { supply: { corn: 0, water: 100 } })[0].severity).toBe("critical");
      expect(events("supplies")[0]).toMatchObject({ severity: "info", id: "supplies:ready" });
      expect(events("system", { supply: { corn: 0, water: 0 } }).some(event => event.scenario === "supplies")).toBe(false);
   });

   it("reports mild actions and escalates an exposed bird during hail", () => {
      expect(events("entities", { rescued: false, thermal: "scanning" })[0].severity).toBe("info");
      expect(events("entities", { rescued: false, weather: "hail" })).toContainEqual(expect.objectContaining({ id: "entities:outside", severity: "critical" }));
      expect(events("entities")[0]).toMatchObject({ id: "entities:rescued", severity: "info" });
   });

   it("classifies dangerous ammonia separately from the ventilation action", () => {
      expect(events("air-quality", { ventilation: { ammonia: 45, threshold: 20, mode: "automatic" } })).toEqual(expect.arrayContaining([
         expect.objectContaining({ id: "air:high", severity: "critical" }),
         expect.objectContaining({ id: "air:automatic", severity: "info" }),
      ]));
   });
});
