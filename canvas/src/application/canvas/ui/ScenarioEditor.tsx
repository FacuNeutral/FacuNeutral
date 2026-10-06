import { useEffect, useRef, Suspense } from "react";
import { Canvas } from "@react-three/fiber";

import CanvasViewport from "../core/CanvasViewport";
import EditorScene, { EditorModels } from "../scene/EditorScene";
import { useEditorStore } from "@/zustand/editor/editor.store";
import type { SceneObject } from "../data/scenarioSchema";
import { SANDBOX_VARIANTS } from "../scene/config/sandboxVariants";
import { footprint, isStructure, snapPosition } from "../scene/config/editorPlacement";
import { sandboxDimensions } from "../scene/config/sandboxSizing";
import { resolvedAnimation } from "../shared/editorAnimations";
import { LightingControls, TerrainControls } from "./EditorEnvironmentControls";
import EditorObjectControls from "./EditorObjectControls";
import { useEditorShortcuts } from "./useEditorShortcuts";

const TYPES: { type: SceneObject["object"]; label: string; category: string }[] = [
   { type: "enclosure", label: "Paredes y cercas", category: "Estructuras" }, { type: "house", label: "Casas", category: "Estructuras" },
   { type: "supply-system", label: "Agua y maíz", category: "Equipamiento" }, { type: "nesting-box", label: "Nidales", category: "Equipamiento" },
   { type: "chicken", label: "Aves", category: "Personajes" }, { type: "farmer", label: "Granjera", category: "Personajes" },
   { type: "tree", label: "Árboles", category: "Entorno" }, { type: "rock", label: "Rocas", category: "Entorno" },
   { type: "flowers", label: "Flores", category: "Entorno" }, { type: "round-leaf", label: "Hojas redondas", category: "Entorno" },
   { type: "long-leaf", label: "Hojas largas", category: "Entorno" }, { type: "cube", label: "Cubo", category: "Pruebas" },
];
const button = "rounded border border-neutral-600 px-3 py-2 text-sm hover:bg-neutral-700 disabled:opacity-40";
function Thumbnail({ object }: { object: SceneObject }) {
   const d = sandboxDimensions(object), b = footprint(object);
   const span = Math.max(b.maxX - b.minX, b.maxZ - b.minZ, d.height * object.size, 0.5);
   const center: [number, number, number] = [(b.minX + b.maxX) / 2, d.height * object.size / 2, (b.minZ + b.maxZ) / 2];
   return <div className="h-44 w-full pointer-events-none" aria-hidden="true">
      <Canvas orthographic frameloop="demand" dpr={1} camera={{ position: [center[0] + 8, center[1] + 6, center[2] + 8], zoom: 125 / span }} gl={{ antialias: true }} onCreated={({ camera }) => camera.lookAt(...center)}>
         <ambientLight intensity={2} /><directionalLight position={[5, 10, 5]} intensity={3} />
         <Suspense fallback={null}><EditorModels objects={[object]} /></Suspense>
      </Canvas>
   </div>;
}
export default function ScenarioEditor() {
   const viewport = useRef<HTMLDivElement>(null);
   useEditorShortcuts(viewport);
   const s = useEditorStore(), scene = s.db.scenarios.find((p) => p.id === s.scenarioId)!;
   const { catalogType, backupName } = s;
   const setCatalogType = (catalogType: SceneObject["object"]) => s.set({ catalogType });
   const setBackupName = (backupName: string) => s.set({ backupName });
   const selected = s.draft ?? scene.objects.find((o) => o.id === s.selectedId);
   useEffect(() => {
      void useEditorStore.getState().load();
      const beforeUnload = (e: BeforeUnloadEvent) => {
         const state = useEditorStore.getState();
         if (state.revision !== state.savedRevision) e.preventDefault();
      };
      window.addEventListener("beforeunload", beforeUnload);
      return () => { window.removeEventListener("beforeunload", beforeUnload); void useEditorStore.getState().save(); };
   }, []);
   const layer = (value: "objects" | "structures") => {
      s.set({ layer: value, selectedId: null, draft: null, dragging: false }); setCatalogType(value === "structures" ? "enclosure" : "tree");
   };
   const catalog = TYPES.find((o) => o.type === catalogType)!;
   const variants = SANDBOX_VARIANTS[catalogType] ?? [{ id: undefined, label: catalog.label }];
   return <div className="flex h-full w-full">
      <div ref={viewport} className="relative min-w-0 flex-1">
         <CanvasViewport controlsEnabled={!s.dragging && !s.draft} onPointerMissed={s.clearSelection}><EditorScene scene={scene} interactive /></CanvasViewport>
         <button className="absolute left-4 top-4 rounded bg-neutral-950/85 px-4 py-2 text-sm text-white" onClick={() => s.set({ focusId: null, cameraRevision: s.cameraRevision + 1 })}>Restaurar cámara</button>
         <div className="absolute bottom-4 left-4 rounded bg-neutral-950/85 p-3 text-xs text-white pointer-events-none">
            {s.mode === "terrain" ? "Haz clic en el terreno para aplicar el pincel" : s.mode === "global" ? "Ajustes globales y valores iniciales por tipo" : s.draft ? "Mueve el mouse y haz clic para colocar · R / rueda gira · Escape cancela" : "Ctrl + clic selecciona · Flechas / arrastre mueve · R / rueda gira · Escape deselecciona"}
         </div>
      </div>
      <aside className="h-full w-[28rem] max-w-[45vw] shrink-0 space-y-4 overflow-y-auto border-l border-neutral-700 bg-neutral-900 p-4 text-neutral-100">
         <div className="flex items-center justify-between"><h1 className="font-semibold">Edición de escenarios</h1>
            <button className={button} onClick={() => { void s.save(); s.clearSelection(); s.set({ editing: false }); }}>Salir</button></div>
         <label className="block text-sm">Escenario<select className="mt-1 w-full rounded bg-neutral-800 p-2" value={s.scenarioId} onPointerDown={s.clearSelection} onChange={(e) => s.selectScenario(e.target.value as typeof s.scenarioId)}>
            {s.db.scenarios.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
         </select></label>
         <p role="status" className="text-xs text-amber-300">{s.status}</p>
         {!s.ready && <button className={button} onClick={() => void s.load()}>Reconectar al proyecto</button>}
         <fieldset disabled={!s.ready || s.dragging || s.busy} className="space-y-4 disabled:opacity-50">
            <div className="flex gap-2">
               <button className={button} disabled={!s.past.length} onClick={s.undo} title="Ctrl + Z">Deshacer</button>
               <button className={button} disabled={!s.future.length} onClick={s.redo} title="Ctrl + Shift + Z">Rehacer</button>
            </div>
            <p className="text-xs text-neutral-400">Ctrl + Z deshace · Ctrl + Shift + Z rehace</p>
            <div className="flex flex-wrap gap-2">{([{ id: "placement", label: "Objetos y estructuras" }, { id: "terrain", label: "Terreno" }, { id: "global", label: "Ajustes globales" }] as const).map((mode) => <button key={mode.id} className={`${button} ${s.mode === mode.id ? "border-amber-400 bg-neutral-700" : ""}`} aria-pressed={s.mode === mode.id} onClick={() => { s.clearSelection(); s.set({ mode: mode.id }); }}>{mode.label}</button>)}</div>
            <p className="text-xs text-neutral-400">Historial: {s.past.length + s.future.length} / 200 cambios</p>
            {s.mode === "terrain" && <TerrainControls scene={scene} />}
            {s.mode === "global" && <>
               <LightingControls scene={scene} />
               <section className="space-y-3 rounded border border-neutral-600 p-3">
                  <h2 className="font-semibold">Valores iniciales por tipo</h2>
                  <select aria-label="Tipo para ajustes globales" className="w-full rounded bg-neutral-800 p-2" value={catalogType} onChange={(e) => setCatalogType(e.target.value as typeof catalogType)}>{TYPES.map((t) => <option key={t.type} value={t.type}>{t.label}</option>)}</select>
                  <EditorObjectControls object={{ id: "defaults", object: catalogType, variant: SANDBOX_VARIANTS[catalogType]?.[0]?.id, position: [0, 0, 0], rotation: 0, free: false, size: 1, ...scene.defaults?.[catalogType] }} onChange={(patch) => {
                     const defaults = scene.defaults?.[catalogType] ?? { size: 1, animation: resolvedAnimation({ object: catalogType, variant: SANDBOX_VARIANTS[catalogType]?.[0]?.id }) };
                     s.patchScenario({ defaults: { ...scene.defaults, [catalogType]: { ...defaults, ...patch } } });
                  }} />
                  <p className="text-xs text-neutral-400">Se usan al crear o reemplazar modelos. Puedes aplicarlos también a todos los objetos de este tipo en el escenario.</p>
                  <button className={button} disabled={!scene.defaults?.[catalogType]} onClick={() => s.applyDefaults(catalogType)}>Aplicar a todos los objetos de este tipo</button>
               </section>
            </>}
            {s.mode === "placement" && <>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.focusEnabled} onChange={(e) => s.set({ focusEnabled: e.target.checked, focusId: null })} />Enfocar con Ctrl + Shift + clic (vista de animaciones)</label>
            <div className="flex gap-2"><button className={button} aria-pressed={s.layer === "objects"} onClick={() => layer("objects")}>Objetos</button>
               <button className={button} aria-pressed={s.layer === "structures"} onClick={() => layer("structures")}>Estructuras</button></div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.isolated} onChange={(e) => s.set({ isolated: e.target.checked })} />Ocultar la otra capa</label>
            {selected && <section className="space-y-2 rounded border border-amber-500/50 p-3">
               <EditorObjectControls object={selected} onChange={s.patchSelected} />
               <p className="text-sm">{TYPES.find((t) => t.type === selected.object)?.label} · {selected.variant}</p>
               <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={selected.free} disabled={isStructure(selected)} onChange={(e) => s.patchSelected({ free: e.target.checked })} />Movimiento libre (permite colisiones)</label>
               {isStructure(selected) && <p className="text-xs text-neutral-400">Estructura: cuadrícula y giros de 90° obligatorios.</p>}
               <p className="text-xs">X {selected.position[0].toFixed(3)} · Z {selected.position[2].toFixed(3)} · {selected.rotation}°</p>
               <button className={button} onClick={() => s.rotateSelected()}>Girar {isStructure(selected) ? 90 : 45}°</button>{" "}<button className={button} onClick={() => s.draft ? s.clearSelection() : s.remove()}>{s.draft ? "Cancelar" : "Eliminar"}</button>
               {["gate", "double-gate"].includes(selected.variant ?? "") && <label className="flex gap-2 text-sm"><input type="checkbox" checked={!!selected.open} onChange={(e) => s.patchSelected({ open: e.target.checked })} />Puerta abierta</label>}
            </section>}
            <label className="block text-sm">Catálogo por tipo<select className="mt-1 w-full rounded bg-neutral-800 p-2" value={catalogType} onChange={(e) => setCatalogType(e.target.value as typeof catalogType)}>
               {[...new Set(TYPES.map((t) => t.category))].map((category) => <optgroup key={category} label={category}>
                  {TYPES.filter((t) => t.category === category && (selected || (s.layer === "structures") === isStructure({ object: t.type }))).map((t) => <option key={t.type} value={t.type}>{t.label}</option>)}
               </optgroup>)}
            </select></label>
            {selected && <p className="text-xs text-amber-300">Elige un modelo para reemplazar el seleccionado. Escape permite agregar uno nuevo.</p>}
            <div className="grid grid-cols-2 gap-2">
               {variants.map(({ id, label }) => {
                  const object: SceneObject = { id: "preview", object: catalogType, variant: id, position: [0, 0, 0], size: 1, rotation: 0, free: false };
                  return <button className={button} key={`${catalogType}-${id ?? "default"}`} onClick={() => { if (selected) { s.replaceSelected(catalogType, id); return; } const draft = { ...object, ...scene.defaults?.[catalogType], id: crypto.randomUUID() }; draft.position = snapPosition(draft, 0, 0); s.set({ draft, selectedId: null }); }}>
                     <Thumbnail object={object} /><span>{label}</span>
                  </button>;
               })}
            </div>
            <details open><summary className="cursor-pointer text-sm">Objetos del escenario ({scene.objects.length})</summary>
               <div className="mt-2 max-h-56 space-y-1 overflow-y-auto">
                  {TYPES.map((type) => { const items = scene.objects.filter((o) => o.object === type.type && isStructure(o) === (s.layer === "structures"));
                     return items.length > 0 && <div key={type.type}><p className="mt-2 text-xs text-neutral-400">{type.label}</p>{items.map((o, i) => <button className={`${button} block w-full text-left ${s.selectedId === o.id ? "border-amber-400" : ""}`} key={o.id} onClick={() => s.select(o.id)}>{o.variant ?? type.label} · {i + 1}</button>)}</div>; })}
               </div>
            </details>
            </>}
            <div className="flex gap-2"><button className={button} onClick={() => void s.save()}>Guardar / reintentar</button><button className={button} onClick={() => void s.backup()}>Crear backup</button></div>
            <details onToggle={(e) => { if (e.currentTarget.open) void s.listBackups(); }}><summary className="cursor-pointer text-sm">Restaurar backup</summary>
               <p className="my-2 text-xs text-neutral-400">Restaura los cinco escenarios. Antes se respalda el estado actual.</p>
               <select aria-label="Backup" className="w-full bg-neutral-800 p-2 text-xs" value={backupName} onChange={(e) => setBackupName(e.target.value)}><option value="">Seleccionar backup</option>{s.backups.map((name) => <option key={name} value={name}>{name}</option>)}</select>
               <button className={`${button} mt-2`} disabled={!backupName} onClick={() => void s.restore(backupName)}>Restaurar los cinco escenarios</button>
            </details>
         </fieldset>
      </aside>
   </div>;
}

