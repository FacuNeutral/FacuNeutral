import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { gzip } from "node:zlib";
import { promisify } from "node:util";
import { build, type Connect, type Plugin } from "vite";
import type { terrainBakes } from "../../../../scripts/bake-terrain";

const zip = promisify(gzip);
const source = "app/iagro/use-cases/canvas";
const scenarioFile = `${source}/data/scenarios.json`;
const baker = "scripts/bake-terrain.ts";
const renderDirectories = ["assets", "core", "scene", "environment", "objects", "shared"];
const revisionFiles = ["package-lock.json", "app/iagro/use-cases/vite/canvas-cache.ts", baker, `${source}/Canvas.tsx`, `${source}/data/scenarioSchema.ts`];
const presentationFiles = new Set(["loadingSession.tsx", "LoadingHologram.tsx", "LoadingArrival.tsx", "LoadingPoints.tsx", "FpsCounter.tsx", "ViewportMetrics.tsx"]);

function affectsRevision(file: string) {
   return revisionFiles.includes(file) || (
      renderDirectories.some(directory => file.startsWith(`${source}/${directory}/`))
      && !presentationFiles.has(path.basename(file))
      && /\.(ts|tsx|glb|gltf|fbx|obj|bin|png|jpe?g|webp|ktx2|hdr|exr)$/i.test(file)
      && !/\.(test|spec|preview)\./.test(file)
   );
}

function rendererRevision(root: string) {
   const hash = createHash("sha256");
   const include = (file: string) => {
      hash.update(file);
      hash.update(readFileSync(path.join(root, file)));
   };
   const visit = (directory: string) => {
      for (const entry of readdirSync(path.join(root, directory), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
         const file = `${directory}/${entry.name}`;
         if (entry.isDirectory()) visit(file);
         else if (affectsRevision(file)) include(file);
      }
   };
   for (const directory of renderDirectories) visit(`${source}/${directory}`);
   for (const file of revisionFiles) include(file);
   return hash.digest("hex").slice(0, 20);
}

export default function canvasCachePlugin(): Plugin {
   let root: string;
   let revision: string;
   let revisionDirty = false;
   let base = "/";
   let latest: Promise<{ revision: string; keys: string[] }> | undefined;
   let inputSignature: string | undefined;
   let buildBakes: typeof terrainBakes | undefined;
   let bakerRevision: string | undefined;
   let queue: Promise<unknown> = Promise.resolve();

   async function generate(currentRevision: string, scenarioText: string, force: boolean) {
      if (!buildBakes || bakerRevision !== currentRevision) {
         const entry = path.join(root, baker);
         const bundle = await build({
            configFile: false, root, logLevel: "silent",
            resolve: { alias: { "@": path.join(root, "app") } },
            define: { "import.meta.url": JSON.stringify(pathToFileURL(entry).href) },
            ssr: { noExternal: true },
            build: { ssr: entry, write: false, minify: false },
         });
         if (Array.isArray(bundle) || !("output" in bundle)) throw new Error("Expected one terrain baker bundle");
         const chunk = bundle.output.find(output => output.type === "chunk" && output.isEntry);
         if (!chunk || chunk.type !== "chunk") throw new Error("Terrain baker entry was not emitted");
         const url = `data:text/javascript;base64,${Buffer.from(chunk.code).toString("base64")}`;
         buildBakes = (await import(/* @vite-ignore */ url)).terrainBakes as typeof terrainBakes;
         bakerRevision = currentRevision;
      }
      const bakes = buildBakes(JSON.parse(scenarioText));
      const directory = path.join(root, "cache", currentRevision);
      await mkdir(directory, { recursive: true });
      for (const [key, bake] of bakes) {
         // The gzip stream is part of the package format, not HTTP content encoding.
         const output = path.join(directory, `${key}.terrain`);
         if (!force && await readFile(output).then(bytes => bytes.length > 0, () => false)) continue;
         const pending = `${output}.${process.pid}.tmp`;
         await writeFile(pending, await zip(bake()));
         await rename(pending, output);
      }
      return { revision: currentRevision, keys: [...bakes.keys()] };
   }

   function ensure(force = false, development = false) {
      if (development && (revisionDirty || force)) {
         revision = rendererRevision(root);
         revisionDirty = false;
      }
      const currentRevision = revision;
      const scenarioText = readFileSync(path.join(root, scenarioFile), "utf8");
      const signature = currentRevision + createHash("sha256").update(scenarioText).digest("hex");
      if (!force && latest && signature === inputSignature) return latest;
      inputSignature = signature;
      const task = queue.then(() => generate(currentRevision, scenarioText, force));
      latest = task;
      queue = task.catch(() => { if (latest === task) latest = undefined; });
      return task;
   }

   function middleware(development: boolean): Connect.NextHandleFunction {
      return async (req, res, next) => {
         const pathname = new URL(req.url ?? "/", "http://localhost").pathname;
         if (pathname === `${base}api/canvas-cache/rebuild` && req.method === "POST") {
            let sameOrigin = !req.headers.origin;
            try { if (req.headers.origin) sameOrigin = new URL(req.headers.origin).host === req.headers.host; } catch { /* Reject malformed origins. */ }
            if (!sameOrigin) { res.statusCode = 403; res.end(); return; }
            try { await ensure(true, development); res.statusCode = 204; }
            catch (error) { console.error("Canvas cache rebuild failed", error); res.statusCode = 500; }
            res.end();
            return;
         }
         if (!development || req.method !== "GET" || !pathname.startsWith(`${base}cache/development/`)) { next(); return; }
         const match = /^([a-f0-9]{16})\.terrain$/.exec(pathname.slice(`${base}cache/development/`.length));
         if (!match) { res.statusCode = 404; res.end(); return; }
         try {
            const current = await ensure(false, true);
            if (!current.keys.includes(match[1])) { res.statusCode = 204; res.end(); return; }
            const bytes = await readFile(path.join(root, "cache", current.revision, `${match[1]}.terrain`));
            res.setHeader("Content-Type", "application/gzip");
            res.setHeader("Cache-Control", "no-store");
            res.end(bytes);
         } catch (error) {
            console.error("Canvas cache unavailable", error);
            res.statusCode = 503;
            res.end();
         }
      };
   }

   return {
      name: "canvas-cache-revision",
      config(user) {
         root = path.resolve(user.root ?? ".");
         revision = rendererRevision(root);
         return { define: { __CANVAS_CACHE_REVISION__: JSON.stringify(revision) } };
      },
      configResolved(config) { base = config.base === "./" ? "/" : config.base; },
      configureServer(server) {
         server.middlewares.use(middleware(true));
         const warm = (notify = false) => void ensure(false, true).then(() => {
            if (notify) server.ws.send("canvas:terrain-cache-changed", {});
         }).catch(error => server.config.logger.warn(`Canvas prebuild unavailable: ${error}`));
         server.watcher.on("all", (_event, file) => {
            const relative = path.relative(root, file).split(path.sep).join("/");
            if (affectsRevision(relative)) revisionDirty = true;
            if (revisionDirty || relative === scenarioFile) warm(true);
         });
         warm();
      },
      configurePreviewServer(server) { server.middlewares.use(middleware(false)); },
      async generateBundle() {
         const current = await ensure();
         for (const key of current.keys) {
            const fileName = `cache/${current.revision}/${key}.terrain`;
            this.emitFile({ type: "asset", fileName, source: await readFile(path.join(root, fileName)) });
         }
      },
   };
}
