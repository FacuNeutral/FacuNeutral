import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, readFile, writeFile, rm, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createServer, type Server } from "node:http";
import type { Connect } from "vite";
import canvasDebugPlugin from "./vite-plugin-canvas-debug";
import { createDebugSettings } from "./src/application/canvas/development/debug/debugSettings";

let server: Server, root: string, file: string, endpoint: string;
const seed = createDebugSettings();
async function startServer() {
   const plugin = canvasDebugPlugin({ file });
   (plugin.configureServer as (server: unknown) => void)({
      watcher: { unwatch: () => undefined },
      middlewares: { use: (handler: Connect.NextHandleFunction) => {
         server = createServer((req, res) => handler(req, res, () => { res.statusCode = 404; res.end(); }));
      } },
   });
   await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
   endpoint = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/canvas-debug`;
}
const stopServer = () => new Promise<void>(resolve => server.close(() => resolve()));
const command = (body: unknown, method = "PUT") => fetch(endpoint, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const disk = async () => JSON.parse(await readFile(file, "utf8"));

beforeAll(async () => {
   root = await mkdtemp(path.join(tmpdir(), "poultry-debug-settings-"));
   file = path.join(root, "canvas-debug.json");
   await startServer();
});
beforeEach(async () => { await writeFile(file, JSON.stringify(seed)); });
afterAll(async () => {
   await stopServer();
   await rm(file, { force: true }); await rm(`${file}.tmp`, { force: true });
   await rmdir(root);
});

describe("project debugging JSON", () => {
   it("persists current controls on disk and reloads them after restarting the server", async () => {
      const options = { ...seed.current, dpr: 0.75, plainGround: true, weather: "rainy" as const };
      expect((await command({ action: "current", options })).ok).toBe(true);
      expect((await disk()).current).toEqual(options);
      expect((await disk()).defaults).toEqual(seed.defaults);
      await stopServer(); await startServer();
      expect((await (await fetch(endpoint)).json()).current).toEqual(options);
   });

   it("promotes a custom default, then restores it without losing that baseline", async () => {
      const baseline = { ...seed.current, dpr: 1.5, hiddenGroups: ["path-lantern"], dryWater: true, weather: "hailstorm" as const };
      expect((await command({ action: "defaults", options: baseline })).ok).toBe(true);
      await command({ action: "current", options: { ...baseline, dpr: 0.5, dryWater: false, weather: "overcast" } }, "POST");
      const response = await command({ action: "restore" });
      expect(await response.json()).toEqual({ version: 1, current: baseline, defaults: baseline });
      expect(await disk()).toEqual({ version: 1, current: baseline, defaults: baseline });
   });

   it("rejects invalid controls and foreign-origin mutations without damaging the saved JSON", async () => {
      const before = await readFile(file, "utf8");
      expect((await command({ action: "current", options: { ...seed.current, dpr: 20 } })).status).toBe(400);
      expect((await command({ action: "current", options: { ...seed.current, disabledEffects: ["unknown"] } })).status).toBe(400);
      expect((await fetch(endpoint, { method: "PUT", headers: { Origin: "https://example.com" }, body: JSON.stringify({ action: "restore" }) })).status).toBe(403);
      expect(await readFile(file, "utf8")).toBe(before);
   });
});
