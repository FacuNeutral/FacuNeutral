//* @type Helper
//* @context Canvas
//* @utility Shared handle to the active 3D canvas element so tools (clipboard snapshot, lab test runner) can read its pixels. copyCanvasSnapshot is the single clipboard path for Ctrl + Alt + C and the dock capture button.

import { create } from "zustand";

export interface CameraView { automatic: boolean; pan: number; tilt: number; zoom: number; aim: number; aimAtFarmer?: boolean }
export const defaultCameraView: CameraView = { automatic: true, pan: 0, tilt: 0, zoom: 1, aim: 0 };
export const useFarmCameraCapture = create<{
   request: { id: string; canvas: HTMLCanvasElement } | null;
   views: Record<string, CameraView>;
   adjust: (id: string, patch: Partial<CameraView>) => void;
}>((set, get) => ({
   request: null, views: {},
   adjust: (id, patch) => set({ views: { ...get().views, [id]: { ...(get().views[id] ?? defaultCameraView), ...patch } } }),
}));

let active: HTMLCanvasElement | null = null;

export function registerCanvas(canvas: HTMLCanvasElement | null) {
   active = canvas;
}

export function getActiveCanvas() {
   return active;
}

function notify(message: string) {
   const element = document.createElement("div");
   element.textContent = message;
   element.setAttribute("role", "status");
   element.style.cssText = "position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:99999;padding:8px 16px;border-radius:8px;background:#171717;color:#fafafa;font:600 13px system-ui,sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.45);transition:opacity .3s;pointer-events:none";
   document.body.appendChild(element);
   window.setTimeout(() => { element.style.opacity = "0"; }, 1600);
   window.setTimeout(() => element.remove(), 2000);
}

export function copyCanvasSnapshot(canvas: HTMLCanvasElement | null) {
   if (!canvas) return notify("No se pudo capturar el canvas");
   canvas.toBlob((blob) => {
      if (!blob) return notify("No se pudo capturar el canvas");
      navigator.clipboard.write([new ClipboardItem({ "image/png": blob })])
         .then(() => notify("Copiado al portapapeles"))
         .catch(() => notify("No se pudo copiar al portapapeles"));
   }, "image/png");
}
