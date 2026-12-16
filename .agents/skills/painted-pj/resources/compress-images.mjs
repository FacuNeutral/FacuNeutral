/**
 * Extracted/adapted from discord-reset/tools/meshy-converter/src/textures/
 * canvas-engine.ts and batch.ts (2026-10-30). Same Chromium Canvas 2D pipeline:
 * Image.decode -> high smoothing -> drawImage -> toBlob. No AI regeneration.
 * Requires Playwright and its Chromium browser, resolved from --modules-from.
 */
import path from "node:path";
import { createRequire } from "node:module";
import { readdir, readFile, writeFile, mkdir, access } from "node:fs/promises";
import { parseArgs } from "node:util";

const { values } = parseArgs({ options: {
  input: { type: "string" }, output: { type: "string" },
  size: { type: "string", default: "300" },
  "modules-from": { type: "string", default: "canvas/package.json" },
  overwrite: { type: "boolean", default: false },
} });
if (!values.input || !values.output) throw new Error("Usage: node compress-images.mjs --input originals --output runtime [--size 300] [--modules-from canvas/package.json] [--overwrite]");
const size = Number(values.size);
if (!Number.isInteger(size) || size < 1 || size > 8192) throw new Error("Size must be an integer from 1 to 8192.");
const inputDir = await import("node:fs/promises").then(fs => fs.realpath(values.input));
await mkdir(values.output, { recursive: true });
const outputDir = await import("node:fs/promises").then(fs => fs.realpath(values.output));
if (inputDir.toLowerCase() === outputDir.toLowerCase()) throw new Error("Keep originals in a separate input folder.");
const mimeTypes = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".bmp": "image/bmp" };
const entries = (await readdir(inputDir, { withFileTypes: true })).filter(e => e.isFile() && path.extname(e.name).toLowerCase() in mimeTypes).sort((a, b) => a.name.localeCompare(b.name));
if (!entries.length) throw new Error("No supported input images found.");
const destinations = new Set();
const jobs = entries.map(entry => {
  const destination = path.join(outputDir, `${path.parse(entry.name).name}.png`);
  const key = destination.toLowerCase();
  if (destinations.has(key)) throw new Error(`Output collision: ${destination}`);
  destinations.add(key);
  return { source: path.join(inputDir, entry.name), destination };
});
if (!values.overwrite) for (const job of jobs) {
  let exists = true;
  try { await access(job.destination); } catch (error) { if (error.code === "ENOENT") exists = false; else throw error; }
  if (exists) throw new Error(`Output exists: ${job.destination}; use --overwrite to replace derivatives.`);
}
const require = createRequire(path.resolve(values["modules-from"]));
const { chromium } = require("playwright");
const browser = await chromium.launch({ headless: true });
let originalBytes = 0;
let outputBytes = 0;
try {
  const context = await browser.newContext({ serviceWorkers: "block" });
  await context.route("**/*", route => route.abort());
  const page = await context.newPage();
  for (const job of jobs) {
    const input = await readFile(job.source);
    const encoded = await page.evaluate(async ({ base64, mime, size }) => {
      const bytes = Uint8Array.from(atob(base64), ch => ch.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
      try {
        const image = new Image();
        image.src = url;
        await image.decode();
        // Square portraits must share one registration; never crop each frame.
        if (image.naturalWidth !== image.naturalHeight) throw new Error("Square input required; prepare a shared square canvas before compression.");
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas 2D is unavailable.");
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(image, 0, 0, size, size);
        const blob = await new Promise((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error("PNG export failed.")), "image/png"));
        if (blob.type !== "image/png") throw new Error("PNG encoder unavailable.");
        return await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(",")[1]);
          reader.onerror = () => reject(new Error("Output read failed."));
          reader.readAsDataURL(blob);
        });
      } finally { URL.revokeObjectURL(url); }
    }, { base64: input.toString("base64"), mime: mimeTypes[path.extname(job.source).toLowerCase()], size });
    const data = Buffer.from(encoded, "base64");
    await writeFile(job.destination, data, { flag: values.overwrite ? "w" : "wx" });
    originalBytes += input.length;
    outputBytes += data.length;
    console.log(`${path.basename(job.destination)}: ${input.length} -> ${data.length} bytes`);
  }
} finally { await browser.close(); }
console.log(JSON.stringify({ count: jobs.length, size, originalBytes, outputBytes, reductionPercent: Number((100 * (1 - outputBytes / originalBytes)).toFixed(2)) }));
