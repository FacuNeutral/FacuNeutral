//* @type Component
//* @context Canvas
//* @utility Bottom-center dock with the general canvas testing settings, styled like the scenario editor dock: testing mode (off, light, normal, exhaustive), view mode (textured, UV, skeleton) and a capture button that copies the canvas snapshot like Ctrl + Alt + C. Render it inside a positioned container.

import { Bone, Camera, Feather, Frame, Gauge, Palette, PowerOff, ScanSearch } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { TEST_MODES, TEST_MODE_LABELS, VIEW_MODES, VIEW_MODE_LABELS, useCanvasTestSettings, type TestMode, type ViewMode } from "../../state/canvasTestSettings";
import { copyCanvasSnapshot, getActiveCanvas } from "../../core/canvasCapture";
import "../../ui/scenario-editor.css";

const TEST_MODE_ICONS: Record<TestMode, LucideIcon> = { off: PowerOff, light: Feather, normal: Gauge, exhaustive: ScanSearch };
const VIEW_MODE_ICONS: Record<ViewMode, LucideIcon> = { textured: Palette, uv: Frame, skeleton: Bone };

function Tool({ label, icon: Icon, active, title, onClick }: { label: string; icon: LucideIcon; active?: boolean; title?: string; onClick: () => void }) {
   return <button type="button" className={`editor-tool cursor-pointer ${active ? "is-active" : ""}`} aria-pressed={active} title={title} onClick={onClick}>
      <span className="editor-tool-circle"><Icon size={21} strokeWidth={1.6} /></span><span className="editor-tool-label">{label}</span>
   </button>;
}

export default function TestSettingsMenu() {
   const { testMode, viewMode, set } = useCanvasTestSettings();
   return <div className="editor-dock-area">
      <div className="editor-dock" role="toolbar" aria-label="Configuración de pruebas">
         <div className="editor-tool-group" role="group" aria-label="Modo de testing">
            {TEST_MODES.map((mode) => <Tool key={mode} label={TEST_MODE_LABELS[mode].label} icon={TEST_MODE_ICONS[mode]} active={testMode === mode} title={TEST_MODE_LABELS[mode].hint} onClick={() => set({ testMode: mode })} />)}
         </div>
         <div className="editor-tool-group border-l border-[#444b55] pl-2.5" role="group" aria-label="Visualización del modelo">
            {VIEW_MODES.map((mode) => <Tool key={mode} label={VIEW_MODE_LABELS[mode]} icon={VIEW_MODE_ICONS[mode]} active={viewMode === mode} onClick={() => set({ viewMode: mode })} />)}
         </div>
         <div className="editor-tool-group border-l border-[#444b55] pl-2.5" role="group" aria-label="Captura">
            <Tool label="Captura" icon={Camera} title="Captura del canvas (Ctrl + Alt + C)" onClick={() => copyCanvasSnapshot(getActiveCanvas())} />
         </div>
      </div>
   </div>;
}
