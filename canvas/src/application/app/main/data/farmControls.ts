import { create } from "zustand";
import { z } from "zod";
import { dashboard } from "../config/dashboard";
import type { FarmAlert } from "./dashboardSnapshot";

export const alertThresholdsSchema = z.object({
   water: z.number().int().min(1).max(100),
   corn: z.number().int().min(1).max(100),
   ammonia: z.number().int().min(1).max(1000),
});
export type AlertThresholds = z.infer<typeof alertThresholdsSchema>;
export const defaultAlertThresholds: AlertThresholds = {
   water: dashboard.simulation.supplyWarningPercent,
   corn: dashboard.simulation.supplyWarningPercent,
   ammonia: dashboard.simulation.air.threshold,
};
const storageKey = "poultry-track:alert-thresholds";
const motionStorageKey = "poultry-track:outdoor-motion";
const siloNamesStorageKey = "poultry-track:silo-names";
const siloImportanceStorageKey = "poultry-track:silo-importance";
const siloImportanceSchema = z.record(z.string(), z.boolean());
export const siloNameMaxLength = 80;
const siloNamesSchema = z.record(z.string(), z.string().trim().min(1).max(siloNameMaxLength));

function savedSiloNames() {
   try {
      const saved = siloNamesSchema.safeParse(JSON.parse(localStorage.getItem(siloNamesStorageKey) ?? "null"));
      if (saved.success) return saved.data;
   } catch { /* Use configured names when browser storage is unavailable. */ }
   return {};
}

function savedSiloImportance() {
   try {
      const saved = siloImportanceSchema.safeParse(JSON.parse(localStorage.getItem(siloImportanceStorageKey) ?? "null"));
      if (saved.success) return saved.data;
   } catch { /* Use configured priorities when browser storage is unavailable. */ }
   return {};
}

const clockTime = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const motionScheduleSchema = z.object({ enabled: z.boolean(), from: clockTime, to: clockTime });
export type MotionSchedule = z.infer<typeof motionScheduleSchema>;
const motionAlertSchema = z.object({
   id: z.string(), title: z.string(), detail: z.string(), scenario: z.literal("entities"),
   severity: z.literal("warning"), minute: z.number().int().min(0).max(1439), seen: z.literal(false), active: z.literal(false),
   recordedAt: z.number().nonnegative(),
});
const motionStorageSchema = z.object({ schedule: motionScheduleSchema, alerts: z.array(motionAlertSchema) });
type MotionAlert = z.infer<typeof motionAlertSchema>;
function savedMotion() {
   try {
      const saved = motionStorageSchema.safeParse(JSON.parse(localStorage.getItem(motionStorageKey) ?? "null"));
      if (saved.success) return saved.data;
   } catch { /* Use defaults when browser storage is unavailable. */ }
   return { schedule: { enabled: false, from: "00:00", to: "00:00" }, alerts: [] };
}
const initialMotion = savedMotion();

export function motionScheduleIncludes(schedule: MotionSchedule, now: Date) {
   const time = [now.getHours(), now.getMinutes()].map(value => String(value).padStart(2, "0")).join(":");
   if (!schedule.enabled) return false;
   if (schedule.from === schedule.to) return true;
   return schedule.from < schedule.to ? time >= schedule.from && time < schedule.to : time >= schedule.from || time < schedule.to;
}

let scanTimer: ReturnType<typeof setTimeout> | undefined;
function savedThresholds() {
   try {
      const saved = alertThresholdsSchema.safeParse(JSON.parse(localStorage.getItem(storageKey) ?? "null"));
      if (saved.success) return saved.data;
   } catch { /* Use configured defaults when browser storage is unavailable. */ }
   return defaultAlertThresholds;
}

interface FarmControls {
   thresholds: AlertThresholds;
   siloNames: Record<string, string>;
   saveSiloNames: (names: Record<string, string>) => boolean;
   siloImportance: Record<string, boolean>;
   setSiloImportance: (id: string, important: boolean) => boolean;
   ventilation: boolean | null;
   saveThresholds: (thresholds: AlertThresholds) => boolean;
   setVentilation: (enabled: boolean | null) => void;
   cameraMode: "off" | "scanning" | "result" | null;
   scanCompleted: boolean;
   setInfrared: (enabled: boolean) => void;
   startScan: (seconds: number) => void;
   motionSchedule: MotionSchedule;
   motionAlerts: MotionAlert[];
   saveMotionSchedule: (schedule: MotionSchedule) => boolean;
   recordOutdoorMotion: (now: Date) => void;
}

/** Notification preferences persist; manual equipment overrides last only for this session. */
export const useFarmControls = create<FarmControls>((set, get) => ({
   thresholds: savedThresholds(), ventilation: null,
   siloNames: savedSiloNames(),
   siloImportance: savedSiloImportance(),
   setSiloImportance: (id, important) => {
      const next = { ...get().siloImportance, [id]: important };
      try { localStorage.setItem(siloImportanceStorageKey, JSON.stringify(next)); }
      catch { return false; }
      set({ siloImportance: next });
      return true;
   },
   saveSiloNames: names => {
      const result = siloNamesSchema.safeParse({ ...get().siloNames, ...names });
      if (!result.success) return false;
      try { localStorage.setItem(siloNamesStorageKey, JSON.stringify(result.data)); }
      catch { return false; }
      set({ siloNames: result.data });
      return true;
   },
   saveThresholds: input => {
      const result = alertThresholdsSchema.safeParse(input);
      if (!result.success) return false;
      try { localStorage.setItem(storageKey, JSON.stringify(result.data)); }
      catch { return false; }
      set({ thresholds: result.data });
      return true;
   },
   setVentilation: ventilation => set({ ventilation }),
   cameraMode: null,
   scanCompleted: false,
   setInfrared: enabled => {
      clearTimeout(scanTimer);
      set({ cameraMode: enabled ? "result" : "off", scanCompleted: enabled && get().scanCompleted });
   },
   startScan: seconds => {
      clearTimeout(scanTimer);
      set({ cameraMode: "scanning", scanCompleted: false });
      scanTimer = setTimeout(() => set({ cameraMode: "result", scanCompleted: true }), seconds * 1000);
   },
   motionSchedule: initialMotion.schedule,
   motionAlerts: initialMotion.alerts,
   saveMotionSchedule: input => {
      const result = motionScheduleSchema.safeParse(input);
      if (!result.success) return false;
      try { localStorage.setItem(motionStorageKey, JSON.stringify({ schedule: result.data, alerts: get().motionAlerts })); }
      catch { return false; }
      set({ motionSchedule: result.data });
      return true;
   },
   recordOutdoorMotion: now => {
      const { motionSchedule, motionAlerts } = get();
      if (!motionScheduleIncludes(motionSchedule, now)) return;
      const alert = {
         id: `outdoor-motion:${now.getTime()}`, title: "Movimiento exterior",
         detail: "Se detectó movimiento fuera del galpón.", scenario: "entities", severity: "warning",
         minute: now.getHours() * 60 + now.getMinutes(), active: false, seen: false, recordedAt: now.getTime(),
      } satisfies MotionAlert & FarmAlert;
      const alerts = [alert, ...motionAlerts].slice(0, 100);
      try { localStorage.setItem(motionStorageKey, JSON.stringify({ schedule: motionSchedule, alerts })); }
      catch { /* Keep the event available in the current session. */ }
      set({ motionAlerts: alerts });
   },
}));
