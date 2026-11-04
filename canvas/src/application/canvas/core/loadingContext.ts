import { createContext, useContext } from "react";
import type { LoadingSettings } from "./loadingPolicy";
export interface LoadingTask { id: string; label: string; state: "pending" | "active" | "complete" }
export interface LoadingSnapshot { progress: number; label: string; complete: boolean; error?: string; tasks?: LoadingTask[] }
export const INITIAL: LoadingSnapshot = { progress: 0, label: "Preparando escenario", complete: false };
export const LoadingContext = createContext<{ settings: LoadingSettings; cached?: boolean; ready?: boolean; report: (value: LoadingSnapshot) => void } | null>(null);
export const PreparationContext = createContext(false);
export const useScenePreparing = () => useContext(PreparationContext);
export const useLoadingSession = () => useContext(LoadingContext);

