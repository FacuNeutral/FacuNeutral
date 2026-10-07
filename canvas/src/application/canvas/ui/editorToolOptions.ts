import { ArrowDown, ArrowUp, Equal, MousePointer2, Paintbrush, RotateCcw, Waves } from "lucide-react";

export const SOILS = [
   { id: "grass", label: "Pasto" }, { id: "dirt", label: "Tierra" },
   { id: "stone", label: "Piedra" }, { id: "soil", label: "Cultivo" },
] as const;

export const TERRAIN_TOOLS = [
   { id: "select", label: "Seleccionar", icon: MousePointer2 }, { id: "lake", label: "Minilago", icon: Waves },
   { id: "paint", label: "Pintar", icon: Paintbrush }, { id: "raise", label: "Elevar", icon: ArrowUp },
   { id: "lower", label: "Bajar", icon: ArrowDown }, { id: "flatten", label: "Nivelar", icon: Equal },
   { id: "reset", label: "Restaurar", icon: RotateCcw },
] as const;

export type GlobalPanel = "hour" | "lighting" | "atmosphere" | "terrain" | "defaults";
