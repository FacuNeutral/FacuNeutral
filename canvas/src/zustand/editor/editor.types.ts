import type { StateCreator } from "zustand";
import type { Scenario, ScenarioDatabase, SceneObject } from "@/application/canvas/data/scenarioSchema";
import type { EditorSnapshot } from "./editor.prototype";

export interface EditorUiState {
   scenarioId: Scenario["id"];
   selectedId: string | null;
   layer: "objects" | "structures";
   mode: "placement" | "terrain" | "global";
   navigationTool: "edit" | "camera";
   objectTool: "select" | "move" | "rotate" | "scale";
   focusId: string | null;
   cameraRevision: number;
   terrainTool: "paint" | "raise" | "lower" | "flatten" | "reset";
   terrainType: "grass" | "dirt" | "stone" | "soil";
   brushRadius: number;
   isolated: boolean;
   editing: boolean;
   dragging: boolean;
   draft: SceneObject | null;
   catalogType: SceneObject["object"];
   backupName: string;
}
export interface EditorUiSlice extends EditorUiState {
   set: (patch: Partial<EditorUiState>) => void;
   clearSelection: () => void;
   selectScenario: (id: Scenario["id"]) => void;
   select: (id: string) => void;
   focusSelected: () => void;
}
export interface EditorDocumentSlice {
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
