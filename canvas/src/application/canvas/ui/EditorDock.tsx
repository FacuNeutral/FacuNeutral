import { forwardRef, useEffect, useState, type ReactNode, type KeyboardEvent, type ButtonHTMLAttributes } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Box, Check, ChevronLeft, ChevronRight, CircleDashed, Focus, Globe, Grid3X3, Hand, Home, Layers, Lightbulb, Moon, MoreHorizontal, MousePointer2, Move, Redo2, RotateCcw, RotateCw, Scaling, Settings2, Sparkles, Sprout, Sun, Sunrise, Sunset, Trash2, Undo2, Waves } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEditorStore } from "@/zustand/editor/editor.store";
import type { Scenario, SceneObject } from "../data/scenarioSchema";
import { presetLighting, TIME_OF_DAY_HOURS } from "../environment/lighting/timeOfDay";
import { isStructure } from "../scene/config/editorPlacement";
import { EditorSizeControls } from "./EditorObjectControls";

import { PAINT_TEXTURES, SOILS, TERRAIN_TOOLS, type GlobalPanel } from "./editorToolOptions";
import { MODULAR_TILES } from "../scene/terrain/modularTilePresets";

const Tool = forwardRef<HTMLButtonElement, { label: string; icon: LucideIcon; active?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>>(function Tool({ label, icon: Icon, active, ...props }, ref) {
   return <button {...props} ref={ref} type="button" className={`editor-tool ${active ? "is-active" : ""}`} aria-label={props["aria-label"] ?? label} title={props.title ?? label} aria-pressed={active}>
      <span className="editor-tool-circle"><Icon size={21} strokeWidth={1.6} />{props["aria-keyshortcuts"] && <kbd className="editor-tool-shortcut">{props["aria-keyshortcuts"].replace("Shift+", "⇧")}</kbd>}</span><span className="editor-tool-label">{label}</span>
   </button>;
});

function menuKeys(event: KeyboardEvent<HTMLDivElement>) {
   if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
   const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
   const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
   const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : (current + (event.key === "ArrowUp" ? -1 : 1) + buttons.length) % buttons.length;
   event.preventDefault(); buttons[next]?.focus();
}

function Choice({ label, icon: Icon, active, disabled, onClick, children }: { label: string; icon?: LucideIcon; active?: boolean; disabled?: boolean; onClick: () => void; children?: ReactNode }) {
   return <button type="button" className={`editor-choice ${active ? "is-active" : ""}`} aria-pressed={active} disabled={disabled} onClick={onClick}>
      <span className="editor-choice-circle">{children ?? (Icon && <Icon size={19} strokeWidth={1.6} />)}{active && <Check className="editor-choice-check" size={12} />}</span><span>{label}</span>
   </button>;
}

export default function EditorDock({ scene, selected, panel, onPanelChange }: { scene: Scenario; selected?: SceneObject; panel: GlobalPanel; onPanelChange: (panel: GlobalPanel) => void }) {
   const s = useEditorStore();
   const [open, setOpen] = useState<string | null>(null);
   useEffect(() => {
      const closeMenus = () => setOpen(null);
      window.addEventListener("editor-tool-activate", closeMenus);
      return () => window.removeEventListener("editor-tool-activate", closeMenus);
   }, []);
   const blocked = !s.ready || s.busy || s.dragging;
   const close = () => setOpen(null);
   const editing = () => s.set({ navigationTool: "edit" });
   const popup = (id: string, label: string, icon: LucideIcon, active: boolean, content: ReactNode, disabled = blocked, activate?: () => void) => <Popover.Root open={open === id} onOpenChange={(value) => { setOpen(value ? id : null); if (value) activate?.(); }}>
      <Popover.Trigger asChild><Tool label={label} icon={icon} active={active} disabled={disabled} aria-keyshortcuts={id === "move" ? "M" : id === "rotate" ? "Shift+S" : id === "scale" ? "T" : id === "soil" ? "B" : undefined} title={`${label}${id === "move" ? " (M)" : id === "rotate" ? " (Shift + S)" : id === "scale" ? " (T)" : id === "soil" ? " (B)" : ""}`} /></Popover.Trigger>
      <Popover.Portal><Popover.Content side="top" align="center" sideOffset={12} collisionPadding={16} className="editor-popover" data-editor-popover onKeyDown={menuKeys} onEscapeKeyDown={(event) => event.stopPropagation()}>
         <p className="editor-popover-title">{label}</p>{content}<Popover.Arrow className="editor-popover-arrow" />
      </Popover.Content></Popover.Portal>
   </Popover.Root>;
   const activateObject = (objectTool: typeof s.objectTool) => { editing(); s.set({ objectTool }); };
   return <div className="editor-dock-area" key={s.mode}>
      <div className="editor-dock-above">
         <div className="editor-modes" aria-label="Modo de edición">{([
            { id: "terrain", label: "Terreno", icon: Layers }, { id: "placement", label: "Objetos", icon: Box }, { id: "global", label: "Global", icon: Globe }, { id: "optimization", label: "Optimization", icon: Settings2 },
         ] as const).map(({ id, label, icon: Icon }) => <button key={id} disabled={s.dragging} aria-pressed={s.mode === id} className={s.mode === id ? "is-active" : ""} onClick={() => { close(); s.clearSelection(); s.set({ mode: id, navigationTool: id === "global" || id === "optimization" ? "camera" : "edit" }); }}><Icon size={14} />{label}</button>)}</div>
         {s.mode === "terrain" && popup("brush", `Pincel ${s.brushRadius * 2 + 1} × ${s.brushRadius * 2 + 1}`, Grid3X3, false,
            <>{[0, 1, 2, 3].map((radius) => <Choice key={radius} label={`${radius * 2 + 1} × ${radius * 2 + 1}`} icon={Grid3X3} active={s.brushRadius === radius} onClick={() => { s.set({ brushRadius: radius }); close(); }} />)}</>)}
      </div>
      <div className="editor-dock" role="toolbar" aria-label="Herramientas de edición">
         <div className="editor-tool-group editor-navigation">
            <Tool label="Inicio" aria-label="Restaurar cámara" title="Restaurar cámara" icon={Home} disabled={s.dragging} onClick={() => s.set({ focusId: null, cameraRevision: s.cameraRevision + 1 })} />
            <Tool label="Cámara" icon={Hand} title="Cámara (C): controles originales de Three.js" aria-keyshortcuts="C" active={s.navigationTool === "camera"} disabled={s.dragging} onClick={() => { close(); s.set({ navigationTool: "camera" }); }} />
            <Tool label="Enfocar" icon={Focus} aria-keyshortcuts="F" title="Enfocar objeto seleccionado (F)" active={!!s.selectedId && s.focusId === s.selectedId} disabled={!s.selectedId || s.dragging} onClick={s.focusSelected} />
         </div>
         <div className="editor-tool-group editor-context-tools">
            {s.mode === "terrain" && TERRAIN_TOOLS.map(({ id, label, icon }) => id === "paint" ? <span key={id}>{popup("soil", label, icon, s.navigationTool === "edit" && s.terrainTool === id,
               <><p className="editor-menu-note">Suelos · mezcla automática</p>{SOILS.map((soil) => <Choice key={soil.id} label={soil.label} active={s.terrainPreset === "paint" && s.terrainType === soil.id && s.terrainTextureVariant === undefined} onClick={() => { s.set({ terrainType: soil.id, terrainPreset: "paint", terrainTextureVariant: undefined }); close(); }}><span className={`editor-soil soil-${soil.id}`} /></Choice>)}
                  <p className="editor-menu-note">Texturas creadas</p>{PAINT_TEXTURES.map((texture) => <Choice key={texture.id} label={texture.label} active={s.terrainPreset === "paint" && s.terrainType === texture.type && s.terrainTextureVariant === texture.textureVariant} onClick={() => { s.set({ terrainType: texture.type, terrainPreset: "paint", terrainTextureVariant: texture.textureVariant }); close(); }}><span className="editor-soil" style={{ background: `url("${texture.image}") center / cover` }} /></Choice>)}
                  <p className="editor-menu-note">Terrenos decorados y piezas</p>
                  {MODULAR_TILES.map(([preset, title]) => <Choice key={preset} label={title} icon={preset.includes("water") || preset.includes("bank") ? Waves : preset === "border" ? Layers : Sprout} active={s.terrainPreset === preset} onClick={() => { s.set({ terrainPreset: preset }); close(); }} />)}</>, blocked, () => { editing(); s.set({ terrainTool: "paint" }); })}</span>
               : <Tool key={id} label={label} icon={icon} aria-keyshortcuts={id === "select" ? "S" : id === "lake" ? undefined : id === "raise" ? "E" : id === "lower" ? "Shift+E" : id === "flatten" ? "L" : "Shift+L"} active={s.navigationTool === "edit" && s.terrainTool === id} disabled={blocked} onClick={() => { close(); editing(); s.set({ terrainTool: id }); }} />)}
            {s.mode === "placement" && <>
               <Tool label="Seleccionar" icon={MousePointer2} aria-keyshortcuts="S" title="Seleccionar (S)" active={s.navigationTool === "edit" && s.objectTool === "select"} disabled={blocked} onClick={() => { close(); activateObject("select"); }} />
               {popup("move", "Mover", Move, s.navigationTool === "edit" && s.objectTool === "move", <>
                  <Choice label="Cuadrícula" icon={Grid3X3} active={!selected?.free} disabled={!selected} onClick={() => { s.patchSelected({ free: false }); close(); }} />
                  <Choice label="Libre" icon={CircleDashed} active={selected?.free} disabled={!selected || isStructure(selected)} onClick={() => { s.patchSelected({ free: true }); close(); }} />
                  <p className="editor-menu-note">{selected ? "X / Z sobre el suelo · Y ajusta altura. Se permite superponer objetos." : "Selecciona un objeto para moverlo."}</p>
               </>, blocked, () => activateObject("move"))}
               {popup("rotate", "Girar", RotateCw, s.navigationTool === "edit" && s.objectTool === "rotate", <>
                  <Choice label={`Izquierda ${selected && isStructure(selected) ? 90 : 45}°`} icon={ChevronLeft} disabled={!selected} onClick={() => s.rotateSelected(-1)} />
                  <Choice label={`Derecha ${selected && isStructure(selected) ? 90 : 45}°`} icon={ChevronRight} disabled={!selected} onClick={() => s.rotateSelected(1)} />
                  <p className="editor-menu-note">Rotación: {selected?.rotation ?? 0}° · R / Shift + R</p>
               </>, blocked, () => activateObject("rotate"))}
               {popup("scale", "Escalar", Scaling, s.navigationTool === "edit" && s.objectTool === "scale", selected ? <EditorSizeControls object={selected} sizeBase={scene.defaults?.[selected.object]?.sizeBase ?? 1} onChange={(size) => s.patchSelected({ size })} onBaseChange={(size) => s.setSizeBase(selected.object, size)} /> : <p className="editor-menu-note">Selecciona un objeto</p>, blocked, () => activateObject("scale"))}
               {popup("object-more", "Más", MoreHorizontal, false, <>
                  <Choice label="Deseleccionar" icon={MousePointer2} disabled={!selected} onClick={() => { s.clearSelection(); close(); }} />
                  <Choice label={s.draft ? "Cancelar" : "Eliminar"} icon={Trash2} disabled={!selected} onClick={() => { if (s.draft) s.clearSelection(); else s.remove(); close(); }} />
               </>)}
            </>}
            {s.mode === "global" && <>
               {popup("hour", "Hora", Sun, panel === "hour", <>
                  <label className="editor-slider-label">Hora {String(Math.floor(scene.hour)).padStart(2, "0")}:{String(Math.round((scene.hour % 1) * 60)).padStart(2, "0")}<input aria-label="Hora del escenario" type="range" min="0" max="24" step="0.25" value={scene.hour} onChange={(event) => s.patchScenario({ hour: +event.target.value })} /></label>
                  {([{ label: "Mañana", time: "morning", icon: Sunrise }, { label: "Día", time: "day", icon: Sun }, { label: "Tarde", time: "sunset", icon: Sunset }, { label: "Noche", time: "night", icon: Moon }] as const).map((option) => <Choice key={option.label} label={option.label} icon={option.icon} active={scene.hour === TIME_OF_DAY_HOURS[option.time]} onClick={() => { s.patchScenario({ hour: TIME_OF_DAY_HOURS[option.time], lighting: { ...presetLighting(option.time, scene.lighting?.shadows ?? true), lanternIntensity: scene.lighting?.lanternIntensity } }); close(); }} />)}
               </>, blocked, () => onPanelChange("hour"))}
               <Tool label="Luz" icon={Lightbulb} active={panel === "lighting"} disabled={blocked} onClick={() => { close(); onPanelChange("lighting"); }} />
               <Tool label="Ambiente" icon={Sparkles} active={panel === "atmosphere"} disabled={blocked} onClick={() => { close(); onPanelChange("atmosphere"); }} />
               <Tool label="Base" icon={Layers} active={panel === "terrain"} disabled={blocked} onClick={() => { close(); onPanelChange("terrain"); }} />
               <Tool label="Valores" icon={Settings2} active={panel === "defaults"} disabled={blocked} onClick={() => { close(); onPanelChange("defaults"); }} />
               {popup("global-more", "Más", MoreHorizontal, false, <>
                  <p className="editor-menu-note">Restaurar {Object.keys(scene.terrainCells ?? {}).length} baldosas editadas al suelo y relieve generales.</p>
                  <Choice label="Restaurar terreno" icon={RotateCcw} onClick={() => { s.patchScenario({ terrainCells: {} }); close(); }} />
                  <Choice label="Cancelar" icon={ChevronLeft} onClick={close} />
               </>)}
            </>}
         </div>
         <div className="editor-tool-group editor-history">
            <Tool label="Deshacer" icon={Undo2} disabled={blocked || !s.past.length} onClick={s.undo} />
            <Tool label="Rehacer" icon={Redo2} disabled={blocked || !s.future.length} onClick={s.redo} />
         </div>
      </div>
      <p className="editor-dock-help">{s.navigationTool !== "edit" ? "Izquierdo: orbitar · Derecho: desplazar · Rueda: zoom" : s.mode === "global" && s.lanternEdit ? "Clic en poste: colocar / quitar farol · C: cámara · Esc: terminar" : s.mode === "terrain" ? "S seleccionar · Shift + clic agrega/quita · B pintar · E elevar · Esc limpia" : s.draft ? "Clic para colocar · R para girar · Esc cancela" : "M mover · S seleccionar · Shift+S girar · F enfocar"}</p>
   </div>;
}
