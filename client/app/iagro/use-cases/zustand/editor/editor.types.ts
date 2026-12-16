import type { StateCreator } from "zustand";
import type { Scenario, ScenarioDatabase, SceneObject } from "@/iagro/use-cases/canvas/data/scenarioSchema";
import type { EditorSnapshot } from "./editor.prototype";
import type { ModularTileId } from "@/iagro/use-cases/canvas/scene/terrain/modularTilePresets";

export interface EditorUiState {
   scenarioId: Scenario["id"];
   selectedId: string | null;
   layer: "objects" | "structures";
   mode: "placement" | "terrain" | "global" | "optimization";
   navigationTool: "edit" | "camera";
   objectTool: "select" | "move" | "rotate" | "scale";
   focusId: string | null;
   cameraRevision: number;
   terrainTool: "select" | "lake" | "paint" | "raise" | "lower" | "flatten" | "reset";
   selectedTerrain: string[];
   lakeRadius: number;
   lakePopulation: "random" | "empty" | "frog" | "fish";
   terrainType: "grass" | "dirt" | "stone" | "soil" | "straw";
   terrainPreset: ModularTileId | "paint";
   terrainTextureVariant: number | undefined;
   terrainOrientation: 0 | 90 | 180 | 270;
   terrainGrowth: 0 | 1 | 2 | 3;
   brushRadius: number;
   isolated: boolean;
   editing: boolean;
   dragging: boolean;
   draft: SceneObject | null;
   catalogType: SceneObject["object"];
   backupName: string;
   /** Click-to-edit rain puddles in the global environment panel. */
   puddleEdit: boolean;
   lanternEdit: boolean;
   /** Hail zone brush in the global environment panel: allow (violet), block (red), erase or off. */
   hailPaint: "off" | "allow" | "block" | "erase";
   hailBrush: number;
   litterPaint: "off" | "paint" | "erase";
   litterBrush: number;
}
export interface EditorUiSlice extends EditorUiState {
   set: (patch: Partial<EditorUiState>) => void;
   clearSelection: () => void;
   selectScenario: (id: Scenario["id"]) => void;
   select: (id: string) => void;
   focusSelected: () => void;
}
export interface EditorDocumentSlice {
   applyTerrain: (keys: string[]) => void;
   db: ScenarioDatabase;
   revision: number;
   past: EditorSnapshot[];
   future: EditorSnapshot[];
   patchScenario: (patch: Partial<Scenario>) => boolean;
   applyDefaults: (type: SceneObject["object"]) => boolean;
   setSizeBase: (type: SceneObject["object"], size: number) => boolean;
   replaceSelected: (object: SceneObject["object"], variant?: SceneObject["variant"]) => boolean;
   commit: (object: SceneObject) => boolean;
   remove: () => void;
   rotateSelected: (direction?: 1 | -1) => void;
   moveSelected: (x: number, z: number) => void;
   patchSelected: (patch: Partial<SceneObject>) => void;
   undo: () => void;
   redo: () => void;
}
export interface EditorPersistenceSlice {
   status: string;
   ready: boolean;
   busy: boolean;
   savedRevision: number;
   backups: string[];
   load: () => Promise<void>;
   save: () => Promise<void>;
   backup: () => Promise<void>;
   restore: (name: string) => Promise<void>;
   listBackups: () => Promise<void>;
}
export type EditorStore = EditorUiSlice & EditorDocumentSlice & EditorPersistenceSlice;
export type EditorSlice<T> = StateCreator<EditorStore, [], [], T>;
