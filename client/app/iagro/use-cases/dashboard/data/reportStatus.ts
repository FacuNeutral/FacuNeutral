import { dashboard } from "../config/dashboard";
import { airReadingLevel, airState, reserveState, type AirState, type DashboardReading } from "./dashboardSnapshot";

export const reportStates = {
   normal: { label: "Óptimo", fill: "#d7f7e5", ink: "#11603c" },
   warning: { label: "Atención", fill: "#ffedaa", ink: "#744800" },
   critical: { label: "Crítico", fill: "#ffdddd", ink: "#9e202a" },
};

export function reportStatus(reading: DashboardReading): { zone: string; state: AirState } {
   const { id, value, threshold } = reading;
   if (id === "birds") {
      const expected = reading.total ?? dashboard.farm.flockSize;
      return { zone: dashboard.corrals[0].name, state: value === expected ? "normal" : value === 0 ? "critical" : "warning" };
   }
   if (id === "water" || id === "corn") {
      const state = reserveState(value);
      return {
         zone: reading.silo?.name ?? "Jardín",
         state: state === "normal" && threshold !== undefined && value < threshold ? "warning" : state,
      };
   }
   const { level, banded } = airReadingLevel(reading);
   const state = airState(level);
   // A historical high alone cannot establish a critical threshold.
   return { zone: dashboard.farm.site, state: !banded && state === "critical" ? "warning" : state };
}
