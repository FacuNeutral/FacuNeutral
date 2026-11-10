import type { Connect, Plugin } from "vite";
import { readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { appearanceSchema } from "./src/application/canvas/state/appearanceSettings";

export default function canvasAppearancePlugin(file = path.resolve(import.meta.dirname, "src/application/canvas/data/appearance-settings.json")): Plugin {
   let queue = Promise.resolve();
   const middleware: Connect.NextHandleFunction = (req, res, next) => {
      if (req.url?.split("?")[0] !== "/api/canvas-appearance") return next();
      const run = async () => {
         res.setHeader("Content-Type", "application/json"); res.setHeader("Cache-Control", "no-store");
         if (req.method === "GET") { res.end(JSON.stringify(appearanceSchema.parse(JSON.parse(await readFile(file, "utf8"))))); return; }
         if (req.method !== "PUT") { res.statusCode = 405; res.end(); return; }
         if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) { res.statusCode = 403; res.end(); return; }
         let body = "";
         for await (const chunk of req) { body += chunk; if (body.length > 64000) throw new Error("Appearance settings exceed size limit"); }
         const settings = appearanceSchema.parse(JSON.parse(body));
         await writeFile(`${file}.tmp`, JSON.stringify(settings, null, 2) + "\n");
         await rename(`${file}.tmp`, file);
         res.end('{"ok":true}');
      };
      queue = queue.then(run).catch(error => { res.statusCode = 400; res.end(JSON.stringify({ error: String(error) })); });
   };
   return { name: "canvas-appearance", handleHotUpdate(ctx) { if (path.resolve(ctx.file) === file) return []; },
      configureServer(server) { server.middlewares.use(middleware); }, configurePreviewServer(server) { server.middlewares.use(middleware); } };
}
