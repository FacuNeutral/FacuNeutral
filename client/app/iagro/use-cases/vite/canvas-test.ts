import { projectRoot } from "./paths";
//* @type Vite Plugin
//* @context Canvas
//* @utility Dev endpoints of the model test lab: the testing mode (written to `VITE_CANVAS_TEST_MODE` in the physical `canvas/.env`), general view settings and lab state (`settings.json`), snapshot files and per-model test results. The last three live inside the temporary folder `.canvas-test/`.

import type { Plugin, Connect } from "vite";
import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";

const TEST_MODES = ["off", "light", "normal", "exhaustive"];
const VIEW_MODES = ["textured", "uv", "skeleton"];
const STATUSES = ["ok", "false", "pending"];
const TEST_MODE_KEY = "VITE_CANVAS_TEST_MODE";

const safe = (value: unknown) => String(value ?? "").replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^\.+/, "").slice(0, 120);

/** Sets `key=value` in a dotenv file and keeps the rest of it; a missing file is seeded from `.env.example`. */
export async function setEnvValue(file: string, key: string, value: string) {
   const current = await readFile(file, "utf8").catch(() => readFile(path.join(path.dirname(file), ".env.example"), "utf8").catch(() => ""));
   const eol = current.includes("\r\n") ? "\r\n" : "\n";
   const line = new RegExp(`^${key}=.*$`, "m");
   const next = line.test(current)
      ? current.replace(line, `${key}=${value}`)
      : `${current}${current === "" || current.endsWith("\n") ? "" : eol}${key}=${value}${eol}`;
   if (next !== current) await writeFile(file, next);
}

export default function canvasTestPlugin(options: { directory?: string; envFile?: string } = {}): Plugin {
   const root = options.directory ?? path.resolve(projectRoot, ".canvas-test");
   const envFile = options.envFile ?? path.resolve(projectRoot, ".env");
   const settingsFile = path.join(root, "settings.json");
   const resultsFile = (model: string) => path.join(root, "results", `${model}.json`);
   let queue = Promise.resolve();
   // Writes are serialized so concurrent snapshot uploads never corrupt a results file.
   const serial = <T,>(task: () => Promise<T>) => { const next = queue.then(task); queue = next.then(() => undefined, () => undefined); return next; };

   const readJson = async (file: string, fallback: unknown) => { try { return JSON.parse(await readFile(file, "utf8")); } catch { return fallback; } };
   const body = (req: Connect.IncomingMessage) => new Promise<Record<string, unknown>>((resolve, reject) => {
      const chunks: Buffer[] = []; let size = 0;
      req.on("data", (chunk: Buffer) => { size += chunk.length; if (size > 30_000_000) { reject(new Error("too large")); req.destroy(); } else chunks.push(chunk); });
      req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); } catch (error) { reject(error); } });
      req.on("error", reject);
   });
   const send = (res: import("node:http").ServerResponse, status: number, value: unknown) => { res.statusCode = status; res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(value)); };

   const middleware: Connect.NextHandleFunction = async (req, res) => {
      try {
         const origin = req.headers.origin;
         if (origin && req.headers.host && new URL(origin).host !== req.headers.host) return send(res, 403, { error: "foreign origin" });
         const route = (req.url ?? "/").split("?")[0];

         if (req.method === "GET" && route === "/settings") return send(res, 200, await readJson(settingsFile, {}));
         if (req.method === "GET" && route.startsWith("/results/")) {
            return send(res, 200, await readJson(resultsFile(safe(decodeURIComponent(route.slice(9)))), null));
         }
         if (req.method === "GET" && route.startsWith("/snapshots/")) {
            const [model, file] = route.slice(11).split("/").map((part) => safe(decodeURIComponent(part)));
            if (!model || !file.endsWith(".png")) return send(res, 404, { error: "not found" });
            try {
               const image = await readFile(path.join(root, "snapshots", model, file));
               res.setHeader("Content-Type", "image/png"); res.setHeader("Cache-Control", "no-store");
               return void res.end(image);
            } catch { return send(res, 404, { error: "not found" }); }
         }
         if (req.method !== "PUT" && req.method !== "POST") return send(res, 404, { error: "not found" });
         const data = await body(req);

         if (route === "/settings") {
            const current = await readJson(settingsFile, {}) as Record<string, unknown>;
            const next = { ...current };
            if (typeof data.testMode === "string") {
               const testMode = data.testMode;
               if (!TEST_MODES.includes(testMode)) return send(res, 400, { error: "testMode" });
               // Vite restarts when .env changes, so the new mode applies to the next page load.
               await serial(() => setEnvValue(envFile, TEST_MODE_KEY, testMode));
            }
            if (typeof data.viewMode === "string") { if (!VIEW_MODES.includes(data.viewMode)) return send(res, 400, { error: "viewMode" }); next.viewMode = data.viewMode; }
            if (data.lab !== undefined) { if (typeof data.lab !== "object" || data.lab === null || Array.isArray(data.lab)) return send(res, 400, { error: "lab" }); next.lab = data.lab; }
            await serial(async () => { await mkdir(root, { recursive: true }); await writeFile(settingsFile, JSON.stringify(next, null, 2) + "\n"); });
            return send(res, 200, next);
         }

         const model = safe(data.modelId);
         if (!model) return send(res, 400, { error: "modelId" });

         if (route === "/run") {
            // Snapshots are kept between runs and overwritten by id; only `reset` (a new model) clears them.
            await serial(async () => {
               const previous = data.reset === true ? null : await readJson(resultsFile(model), null) as Record<string, unknown> | null;
               if (!previous) await rm(path.join(root, "snapshots", model), { recursive: true, force: true });
               await mkdir(path.join(root, "results"), { recursive: true });
               await writeFile(resultsFile(model), JSON.stringify({ tests: [], ...previous, modelId: model, mode: safe(data.mode), startedAt: new Date().toISOString(), finishedAt: null }, null, 2));
            });
            return send(res, 200, { ok: true });
         }
         if (route === "/snapshot" || route === "/result") {
            const id = safe(data.id);
            const status = String(data.status ?? "pending");
            if (!id || !STATUSES.includes(status)) return send(res, 400, { error: "id or status" });
            await serial(async () => {
               const results = await readJson(resultsFile(model), { modelId: model, mode: "manual", startedAt: new Date().toISOString(), finishedAt: null, tests: [] }) as { tests: Record<string, unknown>[] };
               const existing = results.tests.find((test) => test.id === id);
               const entry: Record<string, unknown> = { ...existing, id, status, at: new Date().toISOString() };
               for (const key of ["group", "subgroup", "label", "note"] as const) if (typeof data[key] === "string") entry[key] = data[key];
               if (route === "/snapshot") {
                  const match = /^data:image\/png;base64,(.+)$/.exec(String(data.dataUrl ?? ""));
                  if (!match) throw new Error("dataUrl");
                  const directory = path.join(root, "snapshots", model);
                  await mkdir(directory, { recursive: true });
                  await writeFile(path.join(directory, `${id}.png`), Buffer.from(match[1], "base64"));
                  entry.file = `snapshots/${model}/${id}.png`;
               }
               if (!existing) results.tests.push(entry as never); else Object.assign(existing, entry);
               await mkdir(path.join(root, "results"), { recursive: true });
               await writeFile(resultsFile(model), JSON.stringify(results, null, 2));
            });
            return send(res, 200, { ok: true });
         }
         if (route === "/finish") {
            await serial(async () => {
               const results = await readJson(resultsFile(model), null) as Record<string, unknown> | null;
               if (results) await writeFile(resultsFile(model), JSON.stringify({ ...results, finishedAt: new Date().toISOString() }, null, 2));
            });
            return send(res, 200, { ok: true });
         }
         return send(res, 404, { error: "not found" });
      } catch (error) {
         return send(res, 400, { error: error instanceof Error ? error.message : "bad request" });
      }
   };

   return {
      name: "canvas-test",
      configureServer(server) {
         server.middlewares.use("/__canvas-test", middleware);
         // The temporary folder must not trigger reloads when snapshots are written.
         server.watcher.unwatch(path.join(root, "**"));
      },
   };
}
