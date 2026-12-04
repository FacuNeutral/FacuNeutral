import type { GlobalShortcut, ShortcutHelpEntry, ShortcutKeys } from "./useGlobalShortcut";

const globalShortcut = (id: string, keys: ShortcutKeys, description: string, allowInDialog = false): GlobalShortcut =>
   ({ id, alternatives: [keys], description, allowInDialog });

export const focusSearchShortcut = globalShortcut("focus-search", ["Control", "B"], "Enfocar el buscador");
export const toggleHelpShortcut = globalShortcut("toggle-help", ["Control", "Alt", "H"], "Abrir o cerrar los atajos", true);
export const canvasCaptureShortcut = globalShortcut("canvas-capture", ["Control", "Alt", "C"], "Copiar una captura del canvas al portapapeles");
export const canvasMetricsShortcut = globalShortcut("canvas-metrics", ["Control", "Alt", "R"], "Mostrar u ocultar las métricas del canvas");

const searchEntries: readonly ShortcutHelpEntry[] = [
   { id: "browse-results", alternatives: [["ArrowDown"], ["ArrowUp"]], description: "Recorrer proyectos y subsecciones" },
   { id: "result-edges", alternatives: [["Home"], ["End"]], description: "Ir al primer o al último resultado desde la lista" },
   { id: "activate", alternatives: [["Enter"]], description: "Abrir el resultado enfocado o ejecutar la búsqueda" },
   { id: "next-control", alternatives: [["Tab"], ["Shift", "Tab"]], description: "Pasar al control siguiente o anterior, incluidos los filtros" },
   { id: "change-filter", alternatives: [["ArrowLeft"], ["ArrowRight"]], description: "Cambiar el enfoque dentro de los filtros" },
   { id: "close-results", alternatives: [["Escape"]], description: "Cerrar los resultados y volver al campo de búsqueda" },
];

export const portfolioShortcutGroups = [
   { title: "Sitio", entries: [focusSearchShortcut, toggleHelpShortcut] },
   { title: "Buscador", entries: searchEntries },
   { title: "Canvas 3D", entries: [canvasCaptureShortcut, canvasMetricsShortcut], description: "Disponibles cuando el canvas o su panel de métricas están activos." },
];
