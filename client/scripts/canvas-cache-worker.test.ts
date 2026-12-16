import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, it, vi } from "vitest";

function worker(development = false) {
   const handlers = new Map<string, (event: unknown) => void>();
   const entries = new Map<string, Response>();
   const network = vi.fn(async () => new Response("fresh", { headers: { "content-type": "image/png" } }));
   const cache = {
      match: async (request: Request) => entries.get(request.url)?.clone(),
      put: async (request: Request, response: Response) => { entries.set(request.url, response); },
   };
   const remove = vi.fn();
   runInNewContext(readFileSync("public/canvas-assets-sw.js", "utf8"), {
      URL, fetch: network,
      caches: { open: async () => cache, keys: async () => ["poultry-track:3d-assets:old", "unrelated"], delete: remove },
      self: {
         location: new URL(`https://farm.test/canvas-assets-sw.js?revision=new${development ? "&development" : ""}`),
         addEventListener: (name: string, handler: (event: unknown) => void) => handlers.set(name, handler),
         skipWaiting: vi.fn(), clients: { claim: vi.fn() },
      },
   });
   const fetchAsset = async (path: string, init?: RequestInit) => {
      const pending: Promise<unknown>[] = [];
      let response: Promise<Response> | undefined;
      handlers.get("fetch")!({ request: new Request("https://farm.test" + path, init), respondWith: (value: Promise<Response>) => { response = value; }, waitUntil: (value: Promise<unknown>) => pending.push(value) });
      const result = await response;
      await Promise.all(pending);
      return result;
   };
   return { handlers, entries, network, remove, fetchAsset };
}

it("serves cached production resources without another network request", async () => {
   const test = worker();
   expect(await (await test.fetchAsset("/assets/hen-hash.glb"))!.text()).toBe("fresh");
   expect(await (await test.fetchAsset("/assets/hen-hash.glb"))!.text()).toBe("fresh");
   expect(test.network).toHaveBeenCalledOnce();
});

it("revalidates mutable development resources and survives offline reloads", async () => {
   const test = worker(true);
   const asset = "/app/iagro/use-cases/canvas/assets/hen.glb";
   await test.fetchAsset(asset);
   test.network.mockResolvedValueOnce(new Response("updated"));
   expect(await (await test.fetchAsset(asset))!.text()).toBe("updated");
   test.network.mockRejectedValueOnce(new Error("offline"));
   expect(await (await test.fetchAsset(asset))!.text()).toBe("updated");
});

it("excludes APIs, source wrappers, HTML, scripts and partial range requests", async () => {
   const test = worker();
   for (const path of ["/api/scenarios", "/", "/assets/app.js", "/app/iagro/use-cases/canvas/assets/hen.glb?import", "/assets/hen.glb?raw"]) expect(await test.fetchAsset(path)).toBeUndefined();
   expect(await test.fetchAsset("/assets/hen.glb", { headers: { Range: "bytes=0-10" } })).toBeUndefined();
   expect(test.network).not.toHaveBeenCalled();
});

it("does not persist failed responses or HTML fallbacks", async () => {
   const test = worker();
   test.network.mockResolvedValueOnce(new Response("missing", { status: 404 }));
   await test.fetchAsset("/assets/missing.glb");
   test.network.mockResolvedValueOnce(new Response("<html>", { headers: { "content-type": "text/html" } }));
   await test.fetchAsset("/assets/fallback.glb");
   expect(test.entries.size).toBe(0);
});

it("removes previous renderer revisions while preserving unrelated browser caches", async () => {
   const test = worker();
   let task: Promise<void>;
   test.handlers.get("activate")!({ waitUntil: (value: Promise<void>) => { task = value; } });
   await task!;
   expect(test.remove).toHaveBeenCalledExactlyOnceWith("poultry-track:3d-assets:old");
});
