import { useSyncExternalStore } from "react";
import { decodeTerrainPackage, type TerrainPackage } from "../scene/terrain/terrainPackage";

declare const __CANVAS_CACHE_REVISION__: string;
const requests = new Map<string, Promise<ArrayBuffer | null>>();
const base = `${import.meta.env.BASE_URL}cache/`;
const revision = import.meta.env.DEV ? "development" : __CANVAS_CACHE_REVISION__;

let generation = 0;
const subscribers = new Set<() => void>();
const subscribe = (notify: () => void) => {
   subscribers.add(notify);
   return () => { subscribers.delete(notify); };
};
const getGeneration = () => generation;

export function clearTerrainDownloads() {
   requests.clear();
   generation++;
   for (const notify of subscribers) notify();
}

export function useTerrainCacheGeneration() {
   return useSyncExternalStore(subscribe, getGeneration);
}

import.meta.hot?.on("canvas:terrain-cache-changed", clearTerrainDownloads);

/** Share download bytes. Each mounted terrain owns its own Three geometry handles. */
export function requestTerrainPackage(key: string, cacheGeneration: number) {
   const cacheKey = `${cacheGeneration}:${key}`;
   let request = requests.get(cacheKey);
   if (!request) {
      request = (async () => {
         const response = await fetch(`${base}${revision}/${key}.terrain`, { signal: AbortSignal.timeout(3500) });
         if (!response.ok || !response.body) return null;
         const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
         return await new Response(stream).arrayBuffer();
      })().catch(() => null);
      requests.set(cacheKey, request);
   }
   return request;
}

export function restoreTerrainPackage(bytes: ArrayBuffer | null): TerrainPackage | undefined {
   if (!bytes) return;
   try { return decodeTerrainPackage(bytes); }
   catch { return undefined; }
}

export async function rebuildTerrainCache() {
   const response = await fetch(`${import.meta.env.BASE_URL}api/canvas-cache/rebuild`, { method: "POST" });
   if (!response.ok) throw new Error("Terrain cache rebuild failed");
}
