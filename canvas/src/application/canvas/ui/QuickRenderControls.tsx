import { createContext, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Box, Check, Gauge, Layers, MonitorOff, Sparkles, Zap } from "lucide-react";
import { useQuickRenderSettings } from "../state/quickRenderSettings";
import "./quick-render-controls.css";

// eslint-disable-next-line react-refresh/only-export-components -- The startup toolbar can dock in the designer.
export const QuickRenderControlsTarget = createContext<(element: HTMLDivElement | null) => void>(() => {});

export default function QuickRenderControls({ target }: { target: HTMLDivElement | null }) {
   const { sceneMode, effectsMode, setSceneMode, setEffectsMode } = useQuickRenderSettings();
   const [open, setOpen] = useState<"effects" | "scene" | null>(null);
   const root = useRef<HTMLElement>(null);
   const id = useId();
   useEffect(() => {
      if (!open) return;
      const close = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(null); };
      const escape = (event: KeyboardEvent) => {
         if (event.key === "Escape") {
            root.current?.querySelector<HTMLButtonElement>(`[aria-controls="${id}-${open}"]`)?.focus();
            setOpen(null);
         }
      };
      document.addEventListener("pointerdown", close);
      document.addEventListener("keydown", escape);
      return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", escape); };
   }, [open, id]);
   const groups = [
      { key: "effects" as const, label: "Efectos", value: effectsMode, icon: effectsMode === "performance" ? Zap : Sparkles,
         options: [
            { value: "full", label: "Completo", hint: "Efectos de la configuración actual", icon: Sparkles },
            { value: "performance", label: "Rendimiento", hint: "Fondo e iluminación por hora, lluvia, granizo e infrarroja · sin niebla", icon: Zap },
         ] },
      { key: "scene" as const, label: "Escena", value: sceneMode, icon: sceneMode === "off" ? MonitorOff : Box,
         options: [
            { value: "full", label: "Completa", hint: "Todo el escenario", icon: Box },
            { value: "functional", label: "Zona funcional", hint: "Recinto, casa y terreno que ocupan", icon: Layers },
            { value: "off", label: "Sin 3D", hint: "Solo interfaz · sin renderizador", icon: MonitorOff },
         ] },
   ];
   const controls = <nav ref={root} className="quick-render-controls canvas-control-stack" data-docked={!!target} aria-label="Pruebas rápidas de rendimiento">
      {groups.map(group => <div className="quick-render-group" key={group.key}>
         {open === group.key && <div id={`${id}-${group.key}`} className="quick-render-options" role="group" aria-label={group.label}>
            <div className="quick-render-heading"><Gauge size={14} />{group.label}</div>
            {group.options.map(option => <button key={option.value} type="button" aria-pressed={group.value === option.value} onClick={() => {
               if (group.key === "scene") setSceneMode(option.value as typeof sceneMode);
               else setEffectsMode(option.value as typeof effectsMode);
               setOpen(null);
               root.current?.querySelector<HTMLButtonElement>(`[aria-controls="${id}-${group.key}"]`)?.focus();
            }}><option.icon size={19} /><span><strong>{option.label}</strong><small>{option.hint}</small></span>{group.value === option.value && <Check size={16} />}</button>)}
         </div>}
         <button className="quick-render-trigger" type="button" aria-label={`${group.label}: ${group.options.find(option => option.value === group.value)?.label}`} title={group.label} aria-expanded={open === group.key} aria-controls={`${id}-${group.key}`} data-reduced={group.value !== "full"} onClick={() => setOpen(open === group.key ? null : group.key)}><group.icon size={21} /></button>
      </div>)}
   </nav>;
   return target ? createPortal(controls, target) : controls;
}
