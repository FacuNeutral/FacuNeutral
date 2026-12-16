import { describe, expect, it } from "vitest";
import { dashboard, type MetricId } from "../config/dashboard";
import { airScenarioClimate, dashboardSnapshot, farmAlerts, farmSnapshots, type DashboardTelemetry } from "./dashboardSnapshot";
import { sampleSensor, sensorVariation } from "./sensorSampling";

describe("continuous simulated sensor sampling", () => {
   it("keeps every metric within its unit-specific bound over a day without accumulating drift", () => {
      for (const id of Object.keys(sensorVariation) as MetricId[]) {
         const baseline = dashboard.sensors[id].baseline;
         const base = baseline[baseline.length - 1] || 1;
         const { amplitude } = sensorVariation[id];
         const values = Array.from({ length: 8640 }, (_, second) => sampleSensor(id, base, { seed: 1729, second: second * 10 }));
         expect(Math.max(...values) - base, id).toBeLessThanOrEqual(amplitude + 1e-9);
         expect(base - Math.min(...values), id).toBeLessThanOrEqual(amplitude + 1e-9);
         if (amplitude) expect(new Set(values).size, id).toBeGreaterThan(1);
      }
   });

   it("holds readings for some seconds and changes sensors independently in small steps", () => {
      const series = (id: MetricId, base: number, seed: number) => Array.from({ length: 180 }, (_, second) => sampleSensor(id, base, { seed, second }));
      const temperature = series("temperature", 27.6, 123);
      const humidity = series("humidity", 50, 123);
      expect(temperature.some((value, index) => index > 0 && value === temperature[index - 1])).toBe(true);
      expect(temperature.some((value, index) => index > 0 && value !== temperature[index - 1])).toBe(true);
      expect(temperature.every((value, index) => !index || Math.abs(value - temperature[index - 1]) <= .21)).toBe(true);
      expect(temperature.map((value, index) => value === temperature[index - 1])).not.toEqual(humidity.map((value, index) => value === humidity[index - 1]));
      expect(temperature).not.toEqual(series("temperature", 27.6, 456));
   });

   it("waits at least two seconds between changes, with independent irregular schedules", () => {
      const schedules: number[][] = [];
      for (const id of Object.keys(sensorVariation) as MetricId[]) {
         if (!sensorVariation[id].amplitude) continue;
         const baseline = dashboard.sensors[id].baseline;
         const base = baseline[baseline.length - 1] || 1;
         for (const seed of [123, 456, 789]) {
            const changes: number[] = [];
            let previous = sampleSensor(id, base, { second: 0, seed });
            for (let second = 1; second < 1800; second++) {
               const value = sampleSensor(id, base, { second, seed });
               if (value !== previous) changes.push(second);
               previous = value;
            }
            const gaps = changes.slice(1).map((second, index) => second - changes[index]);
            expect(changes.length, id).toBeGreaterThan(2);
            expect(gaps.every(gap => gap >= 2), id).toBe(true);
            expect(new Set(gaps).size, id).toBeGreaterThan(1);
            schedules.push(changes);
         }
      }
      expect(new Set(schedules.map(schedule => schedule.join(","))).size).toBe(schedules.length);
   });

   it("preserves physical limits, discrete counts, dry weather and exhausted reserves", () => {
      for (let second = 0; second < 120; second++) {
         const sample = { second, seed: 789 };
         for (const id of ["birds", "online", "eggs"] as const) expect(sampleSensor(id, 4, sample)).toBe(4);
         for (const id of ["rain", "water", "corn"] as const) expect(sampleSensor(id, 0, sample)).toBe(0);
         expect(sampleSensor("water", 100, sample)).toBeLessThanOrEqual(100);
         expect(sampleSensor("water", 100, sample)).toBeGreaterThanOrEqual(99.8);
         expect(sampleSensor("humidity", 100, sample)).toBeLessThanOrEqual(100);
         expect(sampleSensor("ammonia", .01, sample)).toBeGreaterThanOrEqual(0);
         expect(sampleSensor("temperature", -5, sample)).toBeLessThan(0);
      }
   });

   it.each(["system", "supplies", "storm", "entities"] as const)("tracks outdoor temperature inside during %s", active => {
      for (const weather of ["clear", "hailstorm"] as const) {
         const telemetry: DashboardTelemetry = {
            weather, wind: "off", thermal: "off", carried: false, rescued: true,
            supply: { water: 72, corn: 64 }, sample: { second: 10, seed: 321 },
         };
         const station = dashboardSnapshot("storm", "", telemetry);
         const snapshots = farmSnapshots(active, dashboardSnapshot(active, "", telemetry), station, undefined, telemetry.sample);
         const outdoor = station.readings.find(reading => reading.id === "temperature")!.value;
         for (const id of ["indoorTemperature", "indoorFeelsLike"]) {
            const indoor = snapshots["air-quality"].readings.find(reading => reading.id === id)!.value;
            expect(Math.abs(indoor - outdoor - 2)).toBeLessThanOrEqual(.51);
         }
      }
   });

   it("keeps cooled readings alive and shares values across views without generating random notifications", () => {
      const base: DashboardTelemetry = {
         weather: "clear", wind: "off", thermal: "off", carried: false, rescued: true,
         supply: { water: 72, corn: 64 }, airClimate: airScenarioClimate("respond", 1000),
         ventilation: { ammonia: 35, threshold: 25, mode: "automatic" },
      };
      const temperatures = new Set<number>();
      const alerts = new Set<string>();
      for (let second = 0; second < 120; second++) {
         const telemetry = { ...base, sample: { second, seed: 321 } };
         const air = dashboardSnapshot("air-quality", "respond", telemetry);
         const weather = dashboardSnapshot("storm", "respond", telemetry);
         const snapshots = farmSnapshots("air-quality", air, weather, undefined, telemetry.sample);
         temperatures.add(air.readings.find(reading => reading.id === "indoorTemperature")!.value);
         expect(snapshots.storm.readings).toEqual(weather.readings);
         expect(snapshots["air-quality"].readings).toEqual(air.readings);
         expect(snapshots.supplies.readings.find(reading => reading.silo?.id === "yard-water")!.value)
            .toBe(dashboardSnapshot("supplies", "", telemetry).readings[0].value);
         alerts.add(JSON.stringify(farmAlerts("air-quality", air, telemetry, "respond")));
      }
      expect(temperatures.size).toBeGreaterThan(1);
      expect(alerts.size).toBe(1);
   });
});
