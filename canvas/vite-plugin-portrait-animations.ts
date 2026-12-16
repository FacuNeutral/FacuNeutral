import type { Connect, Plugin } from "vite";
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import { portraitDatabaseSchema } from "./src/application/canvas/data/portraitAnimations";

/** Serialize validated edits to the authored JSON; reports live with canvas test artifacts. */
export default function portraitAnimationsPlugin(): Plugin {
  const file = path.resolve(import.meta.dirname, "src/application/canvas/data/portrait-animations.json");
  let queue = Promise.resolve();
  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    const endpoint = req.url?.split("?")[0];
    if (endpoint !== "/api/portrait-animations" && endpoint !== "/api/portrait-animations/report") return next();
    queue = queue.then(async () => {
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Cache-Control", "no-store");
      if (req.method === "GET" && endpoint === "/api/portrait-animations") {
        res.end(JSON.stringify(portraitDatabaseSchema.parse(JSON.parse(await readFile(file, "utf8"))))); return;
      }
      if (req.method !== "PUT") { res.statusCode = 405; res.end('{"error":"Method not allowed"}'); return; }
      if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) { res.statusCode = 403; res.end('{"error":"Origin rejected"}'); return; }
      let body = "";
      for await (const chunk of req) { body += chunk; if (body.length > 1000000) throw new Error("Payload exceeds limit"); }
      let destination = file;
      let value = JSON.parse(body);
      if (endpoint.endsWith("/report")) {
        if (value.resolution !== "original" || !Array.isArray(value.frames) || typeof value.characterId !== "string") throw new Error("Original-resolution report required");
        destination = path.resolve(import.meta.dirname, ".canvas-test/portraits/latest.json");
        await mkdir(path.dirname(destination), { recursive: true });
      } else value = portraitDatabaseSchema.parse(value);
      await writeFile(`${destination}.tmp`, JSON.stringify(value, null, 2) + "\n");
      await rename(`${destination}.tmp`, destination);
      res.end('{"ok":true}');
    }).catch(error => { res.statusCode = 400; res.end(JSON.stringify({ error: String(error.message) })); });
  };
  return { name: "portrait-animations", handleHotUpdate(ctx) { if (path.resolve(ctx.file) === file) return []; }, configureServer(s) { s.middlewares.use(middleware); }, configurePreviewServer(s) { s.middlewares.use(middleware); } };
}
