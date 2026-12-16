/* Only immutable 3D resources are cached; HTML, scripts and writable APIs stay live. */
const prefix = "poultry-track:3d-assets:";
const version = new URL(self.location.href).searchParams.get("revision") || "1";
const cacheName = prefix + version;
const development = new URL(self.location.href).searchParams.has("development");
const base = new URL("./", self.location.href).pathname;

self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => event.waitUntil((async () => {
   for (const name of await caches.keys()) {
      if (name.startsWith(prefix) && name !== cacheName) await caches.delete(name);
   }
   await self.clients.claim();
})()));

self.addEventListener("fetch", event => {
   const request = event.request;
   const url = new URL(request.url);
   if (request.method !== "GET" || url.origin !== self.location.origin || request.headers.has("range")) return;
   if (!url.pathname.startsWith(base) || !/\.(glb|gltf|fbx|obj|bin|png|jpe?g|webp|ktx2|hdr|exr)$/i.test(url.pathname)) return;
   // Vite source modules can share the asset extension; never cache their JS wrappers.
   if (url.searchParams.has("import") || url.searchParams.has("url") || url.searchParams.has("raw")) return;
   const sourceAsset = url.pathname.includes("/app/poultry-track/use-cases/canvas/assets/") || url.pathname.includes("/app/poultry-track/use-cases/canvas/models/");
   const builtAsset = url.pathname.startsWith(base + "assets/");
   if (!sourceAsset && !builtAsset) return;
   event.respondWith((async () => {
      let cache, cached;
      try { cache = await caches.open(cacheName); cached = await cache.match(request); } catch { /* Private mode or storage denied. */ }
      // Development URLs are mutable. Revalidate before using them, including HMR edits.
      if (cached && !development) return cached;
      try {
         const response = await fetch(request, development ? { cache: "no-cache" } : undefined);
         if (response.ok && response.status !== 206 && cache && !/javascript|text\/html/.test(response.headers.get("content-type") || "")) {
            const copy = response.clone();
            event.waitUntil(cache.put(request, copy).catch(() => undefined));
         }
         return response;
      } catch (error) {
         if (cached) return cached;
         throw error;
      }
   })());
});
