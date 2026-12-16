import type { CSSProperties } from "react";
import { Bug, Box, FlaskConical, House, Presentation, Clapperboard, Smartphone } from "lucide-react";
import "./environment-designer.css";

export type CanvasSection = "designer" | "editor" | "sandbox" | "lab" | "debug" | "portraits" | "app";
const sections = [
   { id: "portraits", label: "Editor de animaciones", icon: Clapperboard, color: "#83dccc" },
   { id: "debug", label: "Debugging", icon: Bug, color: "#fb923c" },
   { id: "designer", label: "Diseñador de entorno", icon: Presentation, color: "#bf60ff" },
   { id: "app", label: "App", icon: Smartphone, color: "#64e8da" },
   { id: "editor", label: "Editor de la granja", icon: House, color: "#00e0ad" },
   { id: "sandbox", label: "Sandbox de objetos", icon: Box, color: "#ffc343" },
   { id: "lab", label: "Pruebas de modelos", icon: FlaskConical, color: "#19c9ff" },
] as const;

export default function CanvasSectionMenu({ section, onChange }: { section: CanvasSection; onChange: (section: CanvasSection) => void }) {
   return <nav className="canvas-section-menu" aria-label="Secciones principales">{sections.map(({ id, label, icon: Icon, color }) => <button key={id} type="button" style={{ "--section-color": color } as CSSProperties} aria-label={label} title={label} aria-pressed={section === id} onClick={() => onChange(id)}><Icon size={23} strokeWidth={1.7} /><span>{label}</span></button>)}</nav>;
}
