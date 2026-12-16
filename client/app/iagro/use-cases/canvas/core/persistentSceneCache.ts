declare const __CANVAS_CACHE_REVISION__: string;
const revision = typeof __CANVAS_CACHE_REVISION__ === "string" ? __CANVAS_CACHE_REVISION__ : "test";
const prepared = new Set<string>();
let database: IDBDatabase | undefined;
let initialization: Promise<void> | undefined;

/** Browser storage is optional: failed/blocked storage must never block the scene. */
export function initializeSceneCache() {
   return initialization ??= Promise.race([
      readSceneCache(),
      new Promise<void>(resolve => setTimeout(resolve, 2000)),
   ]);
}

async function readSceneCache() {
   try {
      database = await new Promise<IDBDatabase>((resolve, reject) => {
         const request = indexedDB.open("poultry-track:3d-scenes", 1);
         request.onupgradeneeded = () => request.result.createObjectStore("prepared");
         request.onsuccess = () => resolve(request.result);
         request.onerror = () => reject(request.error);
         request.onblocked = () => reject(new Error("Scene cache is blocked"));
      });
      const records = await new Promise<string[]>((resolve, reject) => {
         const request = database!.transaction("prepared").objectStore("prepared").getAllKeys();
         request.onsuccess = () => resolve(request.result as string[]);
         request.onerror = () => reject(request.error);
      });
      for (const key of records) {
         if (key.startsWith(revision + ":")) prepared.add(key);
         else database.transaction("prepared", "readwrite").objectStore("prepared").delete(key);
      }
   } catch { /* Continue with ordinary loading. */ }
}

/** Hash data values, independently of object property insertion order. */
export async function sceneCacheKey(scene: unknown, settings: unknown): Promise<string | undefined> {
   try {
      const serialized = JSON.stringify([scene, settings], (_key, value) => {
         if (!value || typeof value !== "object" || Array.isArray(value)) return value;
         return Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]));
      });
      if (globalThis.crypto?.subtle) {
         const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(serialized));
         return revision + ":" + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
      }
      // Local network HTTP origins may have IndexedDB without Web Crypto.
      // This checksum identifies cached render inputs; it is not a security boundary.
      let first = 0x811c9dc5, second = 0x9e3779b9;
      for (let index = 0; index < serialized.length; index++) {
         const value = serialized.charCodeAt(index);
         first = Math.imul(first ^ value, 0x01000193);
         second = Math.imul(second ^ value, 0x85ebca6b);
      }
      return revision + ":" + [first, second].map(value => (value >>> 0).toString(16).padStart(8, "0")).join("");
   } catch { return undefined; }
}

export const isScenePrepared = (key?: string) => Boolean(key && prepared.has(key));
export function rememberPreparedScene(key?: string, success = true) {
   if (!key) return;
   if (success) prepared.add(key); else prepared.delete(key);
   try {
      const transaction = database?.transaction("prepared", "readwrite");
      // Ignore quota/security errors; the renderer still completes normally.
      if (transaction) { transaction.onerror = () => undefined; transaction.onabort = () => undefined; }
      const store = transaction?.objectStore("prepared");
      if (success) store?.put(Date.now(), key); else store?.delete(key);
   } catch { /* Storage unavailable. */ }
}

export async function clearSceneCache() {
   prepared.clear();
   try {
      await new Promise<void>((resolve, reject) => {
         if (!database) { resolve(); return; }
         const transaction = database.transaction("prepared", "readwrite");
         transaction.objectStore("prepared").clear();
         transaction.oncomplete = () => resolve();
         transaction.onerror = () => reject(transaction.error);
      });
      for (const name of await caches.keys()) if (name.startsWith("poultry-track:3d-assets:")) await caches.delete(name);
   } catch { /* Recreating the renderer remains available without browser storage. */ }
}

export async function initializeCanvasCache() {
   const storage = initializeSceneCache();
   if ("serviceWorker" in navigator && window.isSecureContext) {
      try {
         const url = `${import.meta.env.BASE_URL}canvas-assets-sw.js?revision=${revision}${import.meta.env.DEV ? "&development" : ""}`;
         const registration = await navigator.serviceWorker.register(url, { updateViaCache: "none" });
         // Wait for this revision to control the page before eager model preloads start.
         await new Promise<void>(resolve => {
            const check = () => {
               if (navigator.serviceWorker.controller?.scriptURL === new URL(url, location.href).href) finish();
            };
            const finish = () => { clearTimeout(timer); navigator.serviceWorker.removeEventListener("controllerchange", check); resolve(); };
            const timer = setTimeout(finish, 3000);
            navigator.serviceWorker.addEventListener("controllerchange", check);
            check();
            void registration.update().catch(() => undefined);
         });
      } catch { /* Unsupported policies or storage: use normal network loading. */ }
   }
   await storage;
}
