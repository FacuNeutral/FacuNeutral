import { createContext, createElement, Suspense, useContext, useLayoutEffect, type ReactNode } from "react";
import type { LoadingSettings } from "./loadingPolicy";
export interface LoadingTask { id: string; label: string; state: "pending" | "active" | "complete" }
export interface LoadingSnapshot { progress: number; label: string; complete: boolean; error?: string; tasks?: LoadingTask[] }
export const INITIAL: LoadingSnapshot = { progress: 0, label: "Preparando escenario", complete: false };
export const LoadingContext = createContext<{ settings: LoadingSettings; cached?: boolean; ready?: boolean; report: (value: LoadingSnapshot) => void } | null>(null);
export const PreparationContext = createContext(false);
export const PendingSceneAssets = createContext<Set<object> | null>(null);
export const useScenePreparing = () => useContext(PreparationContext);
export const useLoadingSession = () => useContext(LoadingContext);

function PendingAsset({ pending }: { pending: Set<object> }) {
   useLayoutEffect(() => {
      const token = {};
      pending.add(token);
      return () => { pending.delete(token); };
   }, [pending]);
   return null;
}

/** Let models load in parallel while making their fallbacks visible to scene preparation. */
export function SceneAssetBoundary({ children }: { children: ReactNode }) {
   const pending = useContext(PendingSceneAssets);
   return createElement(Suspense, { fallback: pending ? createElement(PendingAsset, { pending }) : null }, children);
}

