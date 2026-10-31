import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";

/** Invalidate prepared scenes when the renderer, dependencies or runtime assets change. */
export default function canvasCachePlugin(): Plugin {
   return {
      name: "canvas-cache-revision",
      config() {
         const hash = createHash("sha256");
         const visit = (directory: string) => {
            for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
               const file = path.join(directory, entry.name);
               if (entry.isDirectory()) visit(file);
               else if (!/\.(test|spec)\./.test(file)) {
                  hash.update(path.relative(process.cwd(), file));
                  if (/\.(ts|tsx|json|css)$/.test(file)) hash.update(readFileSync(file));
                  else { const stat = statSync(file); hash.update(`${stat.size}:${stat.mtimeMs}`); }
               }
            }
         };
         visit(path.resolve("src/application/canvas"));
         hash.update(readFileSync("package-lock.json"));
         return { define: { __CANVAS_CACHE_REVISION__: JSON.stringify(hash.digest("hex").slice(0, 20)) } };
      },
   };
}
