//* @type Helper
//* @context Canvas
//* @utility Client of the dev test endpoints: stores lab state, snapshots and results in `.canvas-test/` (lab state lives in `settings.json`), and checks that a render is not blank.

import { parseLabState, type LabState } from "./labCatalog";

export type LabTestStatus = "ok" | "false" | "pending";

export interface LabTestEntry { at?: string; id: string; group: string; subgroup: string; label: string; status: LabTestStatus; note?: string; file?: string }
export interface LabTestResults { modelId: string; mode: string; startedAt: string; finishedAt: string | null; tests: LabTestEntry[] }

const BASE = "/__canvas-test";
export const labSnapshotUrl = (file: string, version?: string) => `${BASE}/${file}${version ? `?v=${encodeURIComponent(version)}` : ""}`;
const LEGACY_LAB_KEY = "poultry-track:model-lab";
export const labResultKey = (modelId: string) => modelId.replace(/[^a-zA-Z0-9._-]+/g, "_");

async function post(route: string, body: unknown) {
   const response = await fetch(`${BASE}${route}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
   if (!response.ok) throw new Error(`${route}: ${response.status}`);
}

export const startLabRun = (modelId: string, mode: string, reset = false) => post("/run", { modelId, mode, reset });
export const finishLabRun = (modelId: string) => post("/finish", { modelId });
export const saveLabSnapshot = (modelId: string, entry: Omit<LabTestEntry, "file"> & { dataUrl: string }) => post("/snapshot", { modelId, ...entry });

/** One-time import of the lab state that older versions kept in the browser; the browser copy is removed. */
function takeLegacyLabState(): unknown {
   try {
      const raw = localStorage.getItem(LEGACY_LAB_KEY);
      localStorage.removeItem(LEGACY_LAB_KEY);
      return raw ? JSON.parse(raw) : undefined;
   } catch {
      return undefined;
   }
}

/** Returns null when the dev server cannot be read, so the caller never saves defaults over stored data. */
export async function loadLabState(): Promise<LabState | null> {
   try {
      const response = await fetch(`${BASE}/settings`);
      if (!response.ok) return null;
      const saved = (await response.json()) as { lab?: unknown };
      return parseLabState(saved.lab ?? takeLegacyLabState());
   } catch {
      return null;
   }
}

export async function saveLabState(state: LabState) {
   const response = await fetch(`${BASE}/settings`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lab: state }) });
   if (!response.ok) throw new Error(`settings: ${response.status}`);
}

export async function loadLabResults(modelId: string): Promise<LabTestResults | null> {
   try {
      const response = await fetch(`${BASE}/results/${encodeURIComponent(labResultKey(modelId))}`);
      return response.ok ? await response.json() : null;
   } catch {
      return null;
   }
}

/** Automatic sanity check: a render that is a single flat color means the model is missing, hidden or outside the frame. */
export function analyzeRender(canvas: HTMLCanvasElement): { ok: boolean; note?: string } {
   const size = 96;
   const probe = document.createElement("canvas");
   probe.width = probe.height = size;
   const ctx = probe.getContext("2d", { willReadFrequently: true })!;
   ctx.drawImage(canvas, 0, 0, size, size);
   const data = ctx.getImageData(0, 0, size, size).data;
   const at = (x: number, y: number) => (y * size + x) * 4;
   const corners = [at(0, 0), at(size - 1, 0), at(0, size - 1), at(size - 1, size - 1)];
   const bg = [0, 1, 2].map((c) => corners.reduce((sum, i) => sum + data[i + c], 0) / 4);
   let different = 0;
   for (let i = 0; i < data.length; i += 4) {
      if (Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > 40) different++;
   }
   const share = different / (size * size);
   return share < 0.01 ? { ok: false, note: "Blank render: the model is missing or outside the frame" } : { ok: true };
}
