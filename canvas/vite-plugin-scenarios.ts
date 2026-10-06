import type { Plugin, Connect } from "vite";
import { readFile, writeFile, rename, mkdir, readdir } from "node:fs/promises";
import path from "node:path";
import { databaseSchema } from "./src/application/canvas/data/scenarioSchema";

/** Local project database. Writes and restores are serialized and atomically replaced. */
export default function scenariosPlugin(options: { file?: string; directory?: string } = {}): Plugin {
   const file = options.file ?? path.resolve(import.meta.dirname, "src/application/canvas/data/scenarios.json");
   const directory = options.directory ?? path.resolve(import.meta.dirname, "data/scenario-backups");
   let queue = Promise.resolve();
   const backup = async () => {
      await mkdir(directory, { recursive: true });
      const name = `${new Date().toISOString().replace(/[:.]/g, "-")}-${crypto.randomUUID()}.json`;
      await writeFile(path.join(directory, name), await readFile(file));
      return name;
   };
   const replace = async (value: unknown) => {
      const parsed = databaseSchema.parse(value);
      await writeFile(`${file}.tmp`, JSON.stringify(parsed, null, 2) + "\n");
      await rename(`${file}.tmp`, file);
   };
   const middleware: Connect.NextHandleFunction = (req, res, next) => {
      const url = req.url?.split("?")[0];
      if (!url?.startsWith("/api/scenarios")) return next();
      const run = async () => {
         res.setHeader("Content-Type", "application/json");
         res.setHeader("Cache-Control", "no-store");
         // Reject cross-origin mutations; this endpoint only controls this local project.
         if (req.method !== "GET" && req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) {
            res.statusCode = 403; res.end(JSON.stringify({ error: "Origin rejected" })); return;
         }
         let body = "";
         if (req.method !== "GET") for await (const chunk of req) {
            body += chunk;
            if (body.length > 2_000_000) throw new Error("Database exceeds size limit");
         }
         if (url === "/api/scenarios" && req.method === "GET") res.end(await readFile(file, "utf8"));
         else if (url === "/api/scenarios" && req.method === "PUT") {
            const parsed = databaseSchema.parse(JSON.parse(body));
            await backup(); await replace(parsed); res.end('{"ok":true}');
         } else if (url === "/api/scenarios/backups" && req.method === "GET") {
            await mkdir(directory, { recursive: true });
            res.end(JSON.stringify((await readdir(directory)).filter((name) => name.endsWith(".json")).sort().reverse()));
         } else if (url === "/api/scenarios/backups" && req.method === "POST") res.end(JSON.stringify({ name: await backup() }));
         else if (url === "/api/scenarios/restore" && req.method === "POST") {
            const { name } = JSON.parse(body);
            if (typeof name !== "string" || !/^[\w-]+\.json$/.test(name)) throw new Error("Invalid backup name");
            const parsed = databaseSchema.parse(JSON.parse(await readFile(path.join(directory, name), "utf8")));
            await backup(); await replace(parsed); res.end(JSON.stringify(parsed));
         } else { res.statusCode = 404; res.end('{"error":"Unknown endpoint"}'); }
      };
      queue = queue.then(run).catch((error) => {
         res.statusCode = 400; res.end(JSON.stringify({ error: error instanceof Error ? error.message : "Database error" }));
      });
   };
   return { name: "project-scenarios", handleHotUpdate(ctx) { if (path.resolve(ctx.file) === file) return []; },
      configureServer(server) { server.middlewares.use(middleware); },
      configurePreviewServer(server) { server.middlewares.use(middleware); } };
}
