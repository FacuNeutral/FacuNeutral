import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createServer, type Server } from "node:http";
import canvasTestPlugin, { setEnvValue } from "./vite-plugin-canvas-test";

const PREFIX = "/__canvas-test";
const initialEnv = "VITE_DEV_MODE=true\r\nVITE_CANVAS_TEST_MODE=off\r\nVITE_CANVAS_SANDBOX=true\r\n";

let server: Server, root: string, base: string, envFile: string, settingsFile: string;

beforeAll(async () => {
   root = await mkdtemp(path.join(tmpdir(), "poultry-canvas-test-"));
   envFile = path.join(root, ".env");
   settingsFile = path.join(root, ".canvas-test", "settings.json");
   await writeFile(envFile, initialEnv);
   const plugin = canvasTestPlugin({ directory: path.join(root, ".canvas-test"), envFile });
   const middlewares = { use: (_route: string, handler: (req: unknown, res: unknown, next: () => void) => void) => {
      server = createServer((req, res) => {
         if (!req.url?.startsWith(PREFIX)) { res.statusCode = 404; res.end(); return; }
         req.url = req.url.slice(PREFIX.length) || "/";
         handler(req, res, () => { res.statusCode = 404; res.end(); });
      });
   } };
   (plugin.configureServer as unknown as (server: unknown) => void)({ middlewares, watcher: { unwatch: () => undefined } });
   await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
   base = `http://127.0.0.1:${(server.address() as { port: number }).port}${PREFIX}`;
});

afterAll(async () => {
   await new Promise<void>((resolve) => server.close(() => resolve()));
   await rm(root, { recursive: true, force: true });
});

const put = (body: unknown) => fetch(`${base}/settings`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

describe("canvas testing mode", () => {
   it("writes the test mode into the physical .env and keeps the other lines", async () => {
      expect((await put({ testMode: "exhaustive" })).ok).toBe(true);
      expect(await readFile(envFile, "utf8")).toBe("VITE_DEV_MODE=true\r\nVITE_CANVAS_TEST_MODE=exhaustive\r\nVITE_CANVAS_SANDBOX=true\r\n");
   });

   it("rejects unknown modes without touching .env", async () => {
      const before = await readFile(envFile, "utf8");
      expect((await put({ testMode: "bogus" })).status).toBe(400);
      expect(await readFile(envFile, "utf8")).toBe(before);
   });

   it("keeps the view mode in settings.json and leaves .env alone", async () => {
      const before = await readFile(envFile, "utf8");
      expect((await put({ viewMode: "uv" })).ok).toBe(true);
      expect(JSON.parse(await readFile(settingsFile, "utf8")).viewMode).toBe("uv");
      expect(await readFile(envFile, "utf8")).toBe(before);
   });
});

describe("setEnvValue", () => {
   it("replaces an existing key in LF files", async () => {
      const file = path.join(root, "lf.env");
      await writeFile(file, "A=1\nK=a\nB=2\n");
      await setEnvValue(file, "K", "b");
      expect(await readFile(file, "utf8")).toBe("A=1\nK=b\nB=2\n");
   });

   it("appends a missing key using the file line endings", async () => {
      const file = path.join(root, "crlf.env");
      await writeFile(file, "A=1\r\nB=2");
      await setEnvValue(file, "K", "b");
      expect(await readFile(file, "utf8")).toBe("A=1\r\nB=2\r\nK=b\r\n");
   });

   it("seeds a missing file from .env.example", async () => {
      const dir = await mkdtemp(path.join(root, "seed-"));
      await writeFile(path.join(dir, ".env.example"), "VITE_CANVAS_TEST_MODE=normal\nX=1\n");
      const file = path.join(dir, ".env");
      await setEnvValue(file, "VITE_CANVAS_TEST_MODE", "light");
      expect(await readFile(file, "utf8")).toBe("VITE_CANVAS_TEST_MODE=light\nX=1\n");
   });
});
