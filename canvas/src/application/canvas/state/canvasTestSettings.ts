//* @type Store
//* @context Canvas
//* @utility General canvas testing settings. The test mode is written to `VITE_CANVAS_TEST_MODE` in the physical `canvas/.env` by the dev server (Vite then restarts and reloads the page); the view mode is kept in `.canvas-test/settings.json`.

import { create } from "zustand";

export const TEST_MODES = ["off", "light", "normal", "exhaustive"] as const;
export type TestMode = typeof TEST_MODES[number];

export const VIEW_MODES = ["textured", "uv", "skeleton"] as const;
export type ViewMode = typeof VIEW_MODES[number];

export const TEST_MODE_LABELS: Record<TestMode, { label: string; hint: string }> = {
   off: { label: "Apagado", hint: "No se prueban modelos al crearlos o editarlos." },
   light: { label: "Ligero", hint: "Una imagen frontal sin shaders." },
   normal: { label: "Normal", hint: "UV, texturas con luz y luz base, lo suficiente para la edición." },
   exhaustive: { label: "Exhaustivo", hint: "Todas las vistas, día/tarde/lluvia y, solo si el modelo lo amerita, animaciones con esqueleto." },
};

export const VIEW_MODE_LABELS: Record<ViewMode, string> = { textured: "Texturizado", uv: "UV", skeleton: "Esqueleto" };

const isTestMode = (value: unknown): value is TestMode => TEST_MODES.includes(value as TestMode);
const isViewMode = (value: unknown): value is ViewMode => VIEW_MODES.includes(value as ViewMode);

const envMode = import.meta.env.VITE_CANVAS_TEST_MODE;
const ENDPOINT = "/__canvas-test/settings";

interface CanvasTestSettings {
   testMode: TestMode;
   viewMode: ViewMode;
   set: (patch: Partial<Pick<CanvasTestSettings, "testMode" | "viewMode">>) => void;
}

export const useCanvasTestSettings = create<CanvasTestSettings>((set) => ({
   testMode: isTestMode(envMode) ? envMode : "off",
   viewMode: "textured",
   set: (patch) => {
      set(patch);
      void fetch(ENDPOINT, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) }).catch(() => undefined);
   },
}));

if (import.meta.env.DEV && typeof window !== "undefined") {
   fetch(ENDPOINT).then((response) => response.json()).then((saved: Record<string, unknown>) => {
      if (isViewMode(saved.viewMode)) useCanvasTestSettings.setState({ viewMode: saved.viewMode });
   }).catch(() => undefined);
}
