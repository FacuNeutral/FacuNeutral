import type { Connect, Plugin } from "vite";
import { readFile, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import { controlsDatabaseSchema } from "./src/application/canvas/data/scenarioControls";

/** Small, validated JSON database, separate from authored farm geometry. */
export default function scenarioControlsPlugin(file = path.resolve(import.meta.dirname, "src/application/canvas/data/scneraies.json")): Plugin {
   const databaseFile = path.resolve(file);
   const temporaryFile = `${databaseFile}.tmp`;
   let queue = Promise.resolve();
   const middleware: Connect.NextHandleFunction = (req, res, next) => {
      if (req.url?.split("?")[0] !== "/api/scneraies") return next();
      const run = async () => {
         res.setHeader("Content-Type", "application/json");
         res.setHeader("Cache-Control", "no-store");
         if (req.method === "GET") {
            res.end(JSON.stringify(controlsDatabaseSchema.parse(JSON.parse(await readFile(databaseFile, "utf8")))));
            return;
         }
         if (req.method !== "PUT") { res.statusCode = 405; res.end('{"error":"Method not allowed"}'); return; }
         if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) {
            res.statusCode = 403; res.end('{"error":"Origin rejected"}'); return;
         }
         let body = "";
         for await (const chunk of req) {
            body += chunk;
            if (body.length > 32_000) throw new Error("Controls exceed size limit");
         }
         const database = controlsDatabaseSchema.parse(JSON.parse(body));
         await writeFile(temporaryFile, JSON.stringify(database, null, 2) + "\n");
         await rename(temporaryFile, databaseFile);
         res.end('{"ok":true}');
      };
      queue = queue.then(run).catch(error => {
         res.statusCode = 400;
         res.end(JSON.stringify({ error: error instanceof Error ? error.message : "Database error" }));
      });
   };
   return { name: "scenario-controls",
      // An atomic save can appear as a deletion and creation instead of a change.
      hotUpdate({ file }) {
         const changedFile = path.resolve(file);
         if (changedFile === databaseFile || changedFile === temporaryFile) return [];
      },
      configureServer(server) { server.middlewares.use(middleware); },
      configurePreviewServer(server) { server.middlewares.use(middleware); },
   };
}
