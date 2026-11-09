// Headless model tests for the Model Test Lab: opens the lab in Chromium, runs the plan of the active testing mode
// and stores snapshots + results in canvas/.canvas-test/ so they can be viewed without driving a browser.
//
//   node scripts/model-snapshots.mjs --status
//   node scripts/model-snapshots.mjs --model chicken:brown [--mode auto|light|normal|exhaustive] [--animations walk,peck] [--fresh] [--only <test ids>] [--views front,iso] [--viewmodes uv,textured] [--url http://localhost:8080]
//   node scripts/model-snapshots.mjs --set <modelId> <testId> <ok|false|pending> [note]
//   Add --tuning <group>:<hue-degrees>:<brightness> to check color controls in an isolated browser.
//   Add --corral-paint walls,roof,floor (or none) to check independent corral finishes.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const MODES = ["off", "light", "normal", "exhaustive"];
const key = (value) => value.replace(/[^a-zA-Z0-9._-]+/g, "_");

async function activeMode() {
   try {
      const env = await readFile(path.join(root, ".env"), "utf8");
      const value = /^VITE_CANVAS_TEST_MODE=(\w+)/m.exec(env)?.[1];
      if (MODES.includes(value)) return value;
   } catch { /* no .env */ }
   return "off";
}

const reachable = async (url) => { try { return (await fetch(url)).ok; } catch { return false; } };

if (args.includes("--status")) {
   console.log(await activeMode());
   process.exit(0);
}

if (args.includes("--set")) {
   const [modelId, id, status, ...note] = args.slice(args.indexOf("--set") + 1);
   const base = flag("url") ?? "http://localhost:8080";
   const response = await fetch(`${base}/__canvas-test/result`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ modelId, id, status, note: note.join(" ") || undefined }) });
   console.log(response.ok ? `Updated ${modelId} / ${id} -> ${status}` : `Failed: ${response.status}`);
   process.exit(response.ok ? 0 : 1);
}

const model = flag("model");
if (!model) { console.error("Usage: --model <lab model id> [--mode auto|light|normal|exhaustive] [--animations a,b] [--url <dev server>]"); process.exit(2); }

const requested = flag("mode") ?? "auto";
const mode = requested === "auto" ? await activeMode() : requested;
if (!MODES.includes(mode)) { console.error(`Unknown mode "${mode}"`); process.exit(2); }
if (mode === "off") { console.log("Testing mode is OFF: model tests skipped."); process.exit(0); }

const candidates = [flag("url"), process.env.CANVAS_URL, "http://localhost:8080", "http://localhost:5200", "http://localhost:5173"].filter(Boolean);
let base;
for (const candidate of candidates) if (await reachable(candidate)) { base = candidate; break; }
if (!base) { console.error(`Dev server not reachable (tried ${candidates.join(", ")}). Run "npm run dev" in canvas/ first.`); process.exit(1); }

const { chromium } = await import("@playwright/test");
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })).newPage();
page.on("pageerror", (error) => console.error("[page error]", error.message));

const query = new URLSearchParams({ labModel: model, labRun: mode });
query.set("renderMode", "full");
query.set("effectsMode", "full");
if (flag("animations")) query.set("labAnimations", flag("animations"));
for (const [name, param] of [["only", "labOnly"], ["views", "labViews"], ["viewmodes", "labViewModes"]]) if (flag(name)) query.set(param, flag(name));
if (args.includes("--fresh")) query.set("labReset", "1");
await page.addInitScript(() => localStorage.setItem("poultry-track:canvas-mode", "lab"));
if (flag("corral-paint")) {
   const value = flag("corral-paint");
   const parts = value === "none" ? [] : value.split(",");
   if (parts.some(part => !["walls", "roof", "floor"].includes(part))) {
      await browser.close(); throw new Error("--corral-paint expects walls,roof,floor or none");
   }
   await page.addInitScript(parts => localStorage.setItem("poultry-track:corral-white-paint", JSON.stringify(
      Object.fromEntries(["walls", "roof", "floor"].map(part => [part, parts.includes(part)])),
   )), parts);
}
if (flag("tuning")) {
   const [group, hueValue, brightnessValue] = flag("tuning").split(":");
   const hue = Number(hueValue), brightness = Number(brightnessValue);
   if (!group || hueValue === undefined || brightnessValue === undefined || !Number.isFinite(hue) || !Number.isFinite(brightness) || Math.abs(hue) > 180 || brightness < 0.5 || brightness > 1.5) {
      await browser.close();
      throw new Error("--tuning expects group:hue:brightness with hue -180..180 and brightness 0.5..1.5");
   }
   await page.addInitScript(({ group, hue, brightness }) => {
      localStorage.setItem("poultry-track:terrain-texture-tuning", JSON.stringify({ [group]: { hue, brightness } }));
   }, { group, hue, brightness });
}
await page.goto(`${base}/?${query}`, { waitUntil: "domcontentloaded" });

const deadline = Date.now() + 15 * 60_000;
let last = "";
while (Date.now() < deadline) {
   const status = await page.evaluate(() => window.__labRun ?? null);
   if (status) {
      const line = `${status.state} ${status.done}/${status.total}`;
      if (line !== last) { console.log(line); last = line; }
      if (status.state !== "running") break;
   }
   await new Promise((resolve) => setTimeout(resolve, 1000));
}
await browser.close();

const results = await (await fetch(`${base}/__canvas-test/results/${encodeURIComponent(key(model))}`)).json();
if (!results) { console.error("No results were written (is the model id valid?)."); process.exit(1); }
console.log(`\nMode: ${results.mode} · snapshots: ${path.join(root, ".canvas-test", "snapshots", key(model))}`);
for (const test of results.tests) console.log(`${test.status === "ok" ? "OK     " : test.status === "false" ? "FALSE  " : "PENDING"} ${test.group} / ${test.subgroup} / ${test.label}${test.file ? `  -> ${test.file}` : ""}${test.note ? `  (${test.note})` : ""}`);
process.exitCode = last.startsWith("done") ? 0 : 1;
