// Isolated browser integration: real IndexedDB and service worker, without a GPU model test.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const origin = process.argv[2] || "http://127.0.0.1:8084";
const browser = await chromium.launch({ headless: true });
try {
   const context = await browser.newContext();
   await context.route("**/cache-check", route => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Canvas cache check</title>" }));
   const page = await context.newPage();
   await page.goto(`${origin}/cache-check`);
   const first = await page.evaluate(async () => {
      const cache = await import("/app/iagro/use-cases/canvas/core/persistentSceneCache.ts");
      await cache.initializeCanvasCache();
      const key = await cache.sceneCacheKey({ id: "farm", tiles: 8 }, { shadows: 1024 });
      const cold = !cache.isScenePrepared(key);
      cache.rememberPreparedScene(key);
      const url = "/app/iagro/use-cases/canvas/assets/textures/grass/grass-top-low-1.jpg";
      const asset = await fetch(url);
      const bytes = (await asset.arrayBuffer()).byteLength;
      return { cold, key, bytes, controlled: Boolean(navigator.serviceWorker.controller) };
   });
   assert.ok(first.controlled && first.cold && first.bytes > 0);
   await page.waitForFunction(async () => {
      for (const name of await caches.keys()) if (name.startsWith("poultry-track:3d-assets:")) {
         if (await (await caches.open(name)).match("/app/iagro/use-cases/canvas/assets/textures/grass/grass-top-low-1.jpg")) return true;
      }
      return false;
   });
   await page.reload();
   const restored = await page.evaluate(async () => {
      const cache = await import("/app/iagro/use-cases/canvas/core/persistentSceneCache.ts");
      await cache.initializeCanvasCache();
      return {
         warm: cache.isScenePrepared(await cache.sceneCacheKey({ id: "farm", tiles: 8 }, { shadows: 1024 })),
         changed: cache.isScenePrepared(await cache.sceneCacheKey({ id: "farm", tiles: 9 }, { shadows: 1024 })),
      };
   });
   assert.deepEqual(restored, { warm: true, changed: false });
   await context.setOffline(true);
   const offlineBytes = await page.evaluate(async () => (await (await fetch("/app/iagro/use-cases/canvas/assets/textures/grass/grass-top-low-1.jpg")).arrayBuffer()).byteLength);
   assert.equal(offlineBytes, first.bytes);
   await context.setOffline(false);
   const cleared = await page.evaluate(async () => {
      const cache = await import("/app/iagro/use-cases/canvas/core/persistentSceneCache.ts");
      await cache.clearSceneCache();
      return {
         prepared: cache.isScenePrepared(await cache.sceneCacheKey({ id: "farm", tiles: 8 }, { shadows: 1024 })),
         assets: (await caches.keys()).filter(name => name.startsWith("poultry-track:3d-assets:")).length,
      };
   });
   assert.deepEqual(cleared, { prepared: false, assets: 0 });
   console.log(JSON.stringify({ cold: first.cold, restored, offlineBytes, cleared, result: "passed" }, null, 2));
} finally { await browser.close(); }
