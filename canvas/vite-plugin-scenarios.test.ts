import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createServer, type Server } from "node:http";
import scenariosPlugin from "./vite-plugin-scenarios";

let server: Server, root: string, base: string, file: string;
const seed = { version: 1, scenarios: ["main-1", "main-2", "main-3", "main-4", "testing"].map((id) => ({ id, name: id, hour: 12, tiles: 27, ground: "grass", objects: [] })) };
beforeAll(async () => {
   root = await mkdtemp(path.join(tmpdir(), "poultry-editor-test-")); file = path.join(root, "scenarios.json");
   await writeFile(file, JSON.stringify(seed));
   const plugin = scenariosPlugin({ file, directory: path.join(root, "backups") });
   (plugin.configureServer as Function)({ middlewares: { use: (handler: Function) => {
      server = createServer((req, res) => handler(req, res, () => { res.statusCode = 404; res.end(); }));
   } } });
   await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
   base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/scenarios`;
});
afterAll(async () => {
   await new Promise<void>((resolve) => server.close(() => resolve()));
   await rm(root, { recursive: true, force: true });
});
describe("local scenario database", () => {
   it("writes JSON, automatically backs up, restores and preserves the pre-restore state", async () => {
      expect(await (await fetch(base)).json()).toEqual(seed);
      const modified = structuredClone(seed); modified.scenarios[0].name = "Edited main";
      expect((await fetch(base, { method: "PUT", body: JSON.stringify(modified) })).ok).toBe(true);
      expect(JSON.parse(await readFile(file, "utf8"))).toEqual(modified);
      const backups = await (await fetch(`${base}/backups`)).json(); expect(backups).toHaveLength(1);
      const restored = await fetch(`${base}/restore`, { method: "POST", body: JSON.stringify({ name: backups[0] }) });
      expect(await restored.json()).toEqual(seed);
      const after = await (await fetch(`${base}/backups`)).json(); expect(after).toHaveLength(2);
      const preserved = after.find((name: string) => name !== backups[0]);
      expect(JSON.parse(await readFile(path.join(root, "backups", preserved), "utf8"))).toEqual(modified);
   });
   it("rejects invalid databases, path traversal and foreign-origin writes", async () => {
      expect((await fetch(base, { method: "PUT", body: '{}' })).status).toBe(400);
      expect((await fetch(`${base}/restore`, { method: "POST", body: JSON.stringify({ name: "../scenarios.json" }) })).status).toBe(400);
      expect((await fetch(base, { method: "PUT", headers: { Origin: "https://example.com" }, body: JSON.stringify(seed) })).status).toBe(403);
      expect(JSON.parse(await readFile(file, "utf8"))).toEqual(seed);
   });
   it("creates manual backups", async () => {
      const response = await fetch(`${base}/backups`, { method: "POST", body: '{}' });
      const { name } = await response.json();
      expect(JSON.parse(await readFile(path.join(root, "backups", name), "utf8"))).toEqual(seed);
   });
});
