import { ArrowDown, ArrowUp, Equal, MousePointer2, Paintbrush, RotateCcw, Waves } from "lucide-react";
import { dirtTileTextures, grassTileTextures, stoneTileTextures, strawTileTextures } from "../assets/manifest";
import type { GroundTileType } from "../scene/terrain/terrain.types";

export const PAINT_TEXTURES: { id: string; type: GroundTileType; label: string; textureVariant: number; image: string }[] = [
   ...grassTileTextures.low.top.map((image, textureVariant) => ({ id: `grass-${textureVariant}`, type: "grass" as const, label: `Pasto · ${textureVariant + 1}`, textureVariant, image })),
   ...dirtTileTextures.low.top.map((image, textureVariant) => ({ id: `dirt-${textureVariant}`, type: "dirt" as const, label: `Tierra · ${textureVariant + 1}`, textureVariant, image })),
   ...stoneTileTextures.low.top.map((image, textureVariant) => ({ id: `stone-${textureVariant}`, type: "stone" as const, label: `Piedra · ${textureVariant + 1}`, textureVariant, image })),
   { id: "stone-corner", type: "stone", label: "Piedra · esquina con pasto", textureVariant: 6, image: stoneTileTextures.low.corner },
   { id: "stone-edge", type: "stone", label: "Piedra · borde con pasto", textureVariant: 2, image: stoneTileTextures.low.edge },
   ...strawTileTextures.low.map((image, textureVariant) => ({ id: `straw-${textureVariant}`, type: "straw" as const, label: textureVariant === 0 ? "Paja · sin plumas" : "Paja · con plumas", textureVariant, image })),
];

export const SOILS = [
   { id: "grass", label: "Pasto" }, { id: "dirt", label: "Tierra" },
   { id: "stone", label: "Piedra" }, { id: "soil", label: "Cultivo" }, { id: "straw", label: "Paja" },
] as const;

export const TERRAIN_TOOLS = [
   { id: "select", label: "Seleccionar", icon: MousePointer2 }, { id: "lake", label: "Minilago", icon: Waves },
   { id: "paint", label: "Pintar", icon: Paintbrush }, { id: "raise", label: "Elevar", icon: ArrowUp },
   { id: "lower", label: "Bajar", icon: ArrowDown }, { id: "flatten", label: "Nivelar", icon: Equal },
   { id: "reset", label: "Restaurar", icon: RotateCcw },
] as const;

export type GlobalPanel = "hour" | "lighting" | "atmosphere" | "terrain" | "defaults";
