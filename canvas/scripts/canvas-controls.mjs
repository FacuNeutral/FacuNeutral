// Isolated browser control for agents; UI-only mode is the default workload.
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";

const { values } = parseArgs({ options: {
   url: { type: "string", default: "http://localhost:8080" },
   scene: { type: "string", default: "off" },
   effects: { type: "string", default: "full" },
   section: { type: "string", default: "designer" },
   screenshot: { type: "string" },
   timeout: { type: "string", default: "120000" },
   width: { type: "string", default: "1440" }, height: { type: "string", default: "900" },
   headed: { type: "boolean", default: false },
   "print-url": { type: "boolean", default: false },
   help: { type: "boolean", default: false },
} });
if (values.help) {
   console.log("Usage: npm run canvas:control -- [--url http://localhost:8080] [--scene off|functional|full] [--effects full|performance] [--section designer|editor|sandbox|lab|debug|portraits|app] [--screenshot file.png] [--width 390 --height 844] [--timeout 120000] [--headed] [--print-url]");
   process.exit(0);
}
if (!["off", "functional", "full"].includes(values.scene)) throw new Error("Unknown scene mode.");
if (!["full", "performance"].includes(values.effects)) throw new Error("Unknown effects mode.");
if (!["designer", "editor", "sandbox", "lab", "debug", "portraits", "app"].includes(values.section)) throw new Error("Unknown canvas section.");
const timeout = Number(values.timeout), width = Number(values.width), height = Number(values.height);
if (!Number.isInteger(timeout) || timeout < 1000 || timeout > 600000) throw new Error("Timeout must be 1000..600000 ms.");
if (![width, height].every(size => Number.isInteger(size) && size >= 240 && size <= 7680)) throw new Error("Viewport dimensions must be 240..7680 pixels.");
const url = new URL(values.url);
if (!["http:", "https:"].includes(url.protocol)) throw new Error("URL must use HTTP or HTTPS.");
url.pathname = "/";
// These explicit parameters take precedence over browser preferences before importing 3D.
url.searchParams.delete("labModel");
url.searchParams.delete("portraitLab");
url.searchParams.set("renderMode", values.scene);
url.searchParams.set("effectsMode", values.effects);
url.searchParams.set("canvasSection", values.section);
if (values["print-url"]) { console.log(url.href); process.exit(0); }

const { chromium } = await import("@playwright/test");
const browser = await chromium.launch({ headless: !values.headed });
try {
   const page = await browser.newPage({ viewport: { width, height } });
   page.setDefaultTimeout(timeout);
   const errors = [], modelRequests = [];
   page.on("pageerror", error => errors.push(error.message));
   page.on("request", request => {
      if (/\.(glb|gltf|ktx2|hdr)(\?|$)|\/assets\/textures\//i.test(request.url())) modelRequests.push(request.url());
   });
   await page.goto(url.href, { waitUntil: "domcontentloaded", timeout });
   await page.waitForFunction(() => window.__canvasControls, undefined, { timeout });
   const controls = await page.evaluate(() => window.__canvasControls.getState());
   if (controls.sceneMode !== values.scene || controls.effectsMode !== values.effects) throw new Error("Requested startup controls were not applied.");
   await page.locator(`[data-canvas-page][data-canvas-section="${values.section}"]`).waitFor();
   if (values.section === "designer") await page.locator('.environment-designer[data-loading="false"]').waitFor();
   else if (values.section === "portraits") await page.locator('.portrait-lab[data-ready="true"]').waitFor();
   else if (values.section === "app") await page.locator("[data-app-mount]").waitFor();
   else if (values.scene === "off") await page.locator(".canvas-ui-only").waitFor();
   else if (values.section === "debug") await page.waitForFunction(() => window.__canvasDebug?.metrics, undefined, { timeout });
   else await page.locator("canvas").first().waitFor();
   if (values.screenshot) {
      await mkdir(path.dirname(path.resolve(values.screenshot)), { recursive: true });
      await page.screenshot({ path: values.screenshot });
   }
   const result = await page.evaluate(() => ({
      controls: window.__canvasControls.getState(),
      section: document.querySelector("[data-canvas-page]")?.getAttribute("data-canvas-section"),
      canvases: document.querySelectorAll("canvas").length,
      hud: document.querySelector(".canvas-fps-counter")?.textContent ?? null,
   }));
   console.log(JSON.stringify({ url: url.href, ...result, modelRequests, errors, screenshot: values.screenshot ? path.resolve(values.screenshot) : null }, null, 2));
   if (errors.length) throw new Error("Browser errors occurred; see the JSON report.");
   if ((values.scene === "off" || values.section === "app") && (result.canvases || modelRequests.length)) throw new Error("UI-only check unexpectedly loaded 3D resources.");
} finally { await browser.close(); }
