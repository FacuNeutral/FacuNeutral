import { beforeEach, expect, it, vi } from "vitest";
import { sceneCacheKey, isScenePrepared, rememberPreparedScene, clearSceneCache, initializeSceneCache } from "./persistentSceneCache";

beforeEach(async () => { await clearSceneCache(); });

it("reuses unchanged scenarios and invalidates geometry and rendering changes", async () => {
   const scene = { id: "farm", objects: [{ id: "hen", x: 1 }], terrain: { tiles: 8 } };
   const key = await sceneCacheKey(scene, { shadows: 1024 });
   expect(key).toBeDefined();
   expect(isScenePrepared(key)).toBe(false);
   rememberPreparedScene(key);
   expect(isScenePrepared(await sceneCacheKey(structuredClone(scene), { shadows: 1024 }))).toBe(true);
   expect(isScenePrepared(await sceneCacheKey({ ...scene, objects: [] }, { shadows: 1024 }))).toBe(false);
   expect(isScenePrepared(await sceneCacheKey(scene, { shadows: 2048 }))).toBe(false);
   expect(isScenePrepared(await sceneCacheKey({ ...scene, terrain: { tiles: 12 } }, { shadows: 1024 }))).toBe(false);
});

it("invalidates failed preparations and supports manual cache clearing", async () => {
   const key = await sceneCacheKey({ id: "farm" }, null);
   rememberPreparedScene(key);
   rememberPreparedScene(key, false);
   expect(isScenePrepared(key)).toBe(false);
   rememberPreparedScene(key);
   await clearSceneCache();
   expect(isScenePrepared(key)).toBe(false);
});

it("preserves cached preparations when JSON property order changes", async () => {
   const first = await sceneCacheKey({ id: "farm", terrain: { tiles: 8, seed: 2 } }, { dpr: 1, shadows: 1024 });
   rememberPreparedScene(first);
   const reordered = await sceneCacheKey({ terrain: { seed: 2, tiles: 8 }, id: "farm" }, { shadows: 1024, dpr: 1 });
   expect(isScenePrepared(reordered)).toBe(true);
});

it("continues loading when IndexedDB is unavailable", async () => {
   vi.stubGlobal("indexedDB", undefined);
   await expect(initializeSceneCache()).resolves.toBeUndefined();
   vi.unstubAllGlobals();
});

it("recognizes unchanged render inputs on HTTP origins without Web Crypto", async () => {
   vi.stubGlobal("crypto", undefined);
   try {
      const key = await sceneCacheKey({ id: "farm", tiles: 8 }, null);
      expect(key).toBeDefined();
      rememberPreparedScene(key);
      expect(isScenePrepared(await sceneCacheKey({ tiles: 8, id: "farm" }, null))).toBe(true);
      expect(isScenePrepared(await sceneCacheKey({ id: "farm", tiles: 9 }, null))).toBe(false);
   } finally { vi.unstubAllGlobals(); }
});
