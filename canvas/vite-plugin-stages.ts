import type { Connect, Plugin } from "vite";
import { readFile, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import { stagesSchema, entityProfilesSchema } from "./src/application/canvas/data/stageSchema";

/** Serialized, validated, atomic project database writes; never uses browser storage. */
export default function stagesPlugin(directory = path.resolve(import.meta.dirname, "src/application/canvas/data")): Plugin {
   const databases = { "/api/stages": { file: "stages.json", schema: stagesSchema }, "/api/entity-profiles": { file: "entity-profiles.json", schema: entityProfilesSchema } };
   let queue = Promise.resolve();
   const middleware: Connect.NextHandleFunction = (req, res, next) => {
      const entry = databases[req.url?.split("?")[0] ?? ""];
      if (!entry) return next();
      queue = queue.then(async () => {
         res.setHeader("Content-Type", "application/json"); res.setHeader("Cache-Control", "no-store");
         const file = path.join(directory, entry.file);
         if (req.method === "GET") { res.end(JSON.stringify(entry.schema.parse(JSON.parse(await readFile(file, "utf8"))))); return; }
         if (req.method !== "PUT") { res.statusCode = 405; res.end('{"error":"Method not allowed"}'); return; }
         if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) { res.statusCode = 403; res.end('{"error":"Origin rejected"}'); return; }
         let body = "";
         for await (const chunk of req) { body += chunk; if (body.length > 256_000) throw new Error("Database too large"); }
         const database = entry.schema.parse(JSON.parse(body));
         await writeFile(`${file}.tmp`, JSON.stringify(database, null, 2) + "\n");
         await rename(`${file}.tmp`, file); res.end('{"ok":true}');
      }).catch(error => { res.statusCode = 400; res.end(JSON.stringify({ error: String(error) })); });
   };
   return { name: "stage-databases", handleHotUpdate(ctx) {
      if (Object.values(databases).some(entry => path.resolve(ctx.file) === path.join(directory, entry.file))) return [];
   }, configureServer(server) { server.middlewares.use(middleware); }, configurePreviewServer(server) { server.middlewares.use(middleware); } };
}
