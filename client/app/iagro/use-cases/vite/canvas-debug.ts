import { projectRoot } from "./paths";
import type { Connect, Plugin } from "vite";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { applyDebugCommand, debugCommandSchema, debugSettingsSchema } from "../canvas/development/debug/debugSettings";
import { createHardwareReader } from "./canvas-hardware";

/** Project-backed debug preferences, independent of the scenario database and browser storage. */
export default function canvasDebugPlugin(options: { file?: string } = {}): Plugin {
   const file = options.file ?? path.resolve(projectRoot, "public/canvas-debug.json");
   let queue = Promise.resolve();
   const readHardware = createHardwareReader();
   const middleware: Connect.NextHandleFunction = (req, res, next) => {
      if (req.url?.split("?")[0] === "/api/canvas-debug/hardware") {
         if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) { res.statusCode = 403; res.end(); return; }
         if (req.method !== "GET") { res.statusCode = 405; res.end(); return; }
         res.setHeader("Content-Type", "application/json"); res.setHeader("Cache-Control", "no-store");
         void readHardware().then(value => res.end(JSON.stringify(value))).catch(() => { res.statusCode = 503; res.end('{}'); });
         return;
      }
      if (req.url?.split("?")[0] !== "/api/canvas-debug") return next();
      const run = async () => {
         res.setHeader("Content-Type", "application/json");
         res.setHeader("Cache-Control", "no-store");
         if (req.method !== "GET" && req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) {
            res.statusCode = 403; res.end(JSON.stringify({ error: "Origin rejected" })); return;
         }
         const current = debugSettingsSchema.parse(JSON.parse(await readFile(file, "utf8")));
         if (req.method === "GET") { res.end(JSON.stringify(current)); return; }
         if (req.method !== "PUT" && req.method !== "POST") {
            res.statusCode = 405; res.end(JSON.stringify({ error: "Method not allowed" })); return;
         }
         let body = "";
         for await (const chunk of req) {
            body += chunk;
            if (body.length > 64_000) throw new Error("Debug settings exceed size limit");
         }
         const command = debugCommandSchema.parse(JSON.parse(body));
         const settings = applyDebugCommand(current, command);
         await mkdir(path.dirname(file), { recursive: true });
         await writeFile(`${file}.tmp`, JSON.stringify(settings, null, 2) + "\n");
         await rename(`${file}.tmp`, file);
         res.end(JSON.stringify(settings));
      };
      queue = queue.then(run).catch(error => {
         res.statusCode = 400;
         res.end(JSON.stringify({ error: error instanceof Error ? error.message : "Debug settings error" }));
      });
   };
   return {
      name: "project-canvas-debug",
      configureServer(server) { server.watcher.unwatch(file); server.middlewares.use(middleware); },
      configurePreviewServer(server) { server.middlewares.use(middleware); },
      handleHotUpdate(ctx) { if (path.resolve(ctx.file) === file) return []; },
   };
}
