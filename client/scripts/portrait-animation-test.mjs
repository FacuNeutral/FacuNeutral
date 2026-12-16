import { chromium } from "@playwright/test";
import { mkdir, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";

const { values } = parseArgs({ options: {
  url: { type: "string", default: "http://127.0.0.1:5173" },
  out: { type: "string", default: ".canvas-test/portraits" },
  candidate: { type: "string" }, character: { type: "string", default: "farmer" },
  isolated: { type: "boolean", default: false },
  reduced: { type: "boolean", default: false },
} });
// A candidate is relative to app/iagro/use-cases/assets/images/chat and remains a full-resolution source.
if (values.candidate && !/^[a-z0-9-]+\/originals\/[a-z0-9-]+\.png$/.test(values.candidate)) throw new Error("--candidate must be character-folder/originals/frame.png");
await mkdir(values.out, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, reducedMotion: "no-preference", recordVideo: { dir: values.out, size: { width: 1600, height: 1000 } } });
  page.on("pageerror", error => console.error(error.message));
  if (values.isolated) await page.route(`${values.url}/?portraitLab=1`, route => route.fulfill({ contentType: "text/html", body: `<!doctype html><div id="root" style="height:100vh"></div><script type="module">
    import RefreshRuntime from '/@react-refresh';
    RefreshRuntime.injectIntoGlobalHook(window);
    window.$RefreshReg$ = () => {};
    window.$RefreshSig$ = () => type => type;
    window.__vite_plugin_react_preamble_installed__ = true;
    await import('/@vite/client');
    const {default: PortraitAnimationLab} = await import('/app/iagro/use-cases/canvas/development/PortraitAnimationLab.tsx');
    import React from '/node_modules/.vite/deps/react.js';
    import ReactDOM from '/node_modules/.vite/deps/react-dom_client.js';
    ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(PortraitAnimationLab));
  </script>` }));
  await page.goto(`${values.url}/?portraitLab=1`);
  await page.locator('.portrait-lab[data-ready="true"]').waitFor({ timeout: 60000 });
  const selector = page.getByLabel("Personaje", { exact: true });
  await selector.selectOption(values.character);
  await page.waitForFunction(id => window.__portraitLab?.characterId === id, values.character);
  const report = await page.evaluate(candidate => window.__portraitLab.run(candidate), values.candidate);
  await writeFile(path.join(values.out, "report.json"), JSON.stringify(report, null, 2) + "\n");
  // Save unscaled source files for every tested image, including an unregistered candidate.
  const images = [];
  const savedSheets = new Map();
  for (const frame of report.frames) {
    const [source, fragment] = frame.original.split("#");
    if (fragment) {
      let file = savedSheets.get(source);
      if (!file) {
        file = `sheet-${savedSheets.size + 1}.png`;
        const response = await page.request.get(`${values.url}/app/iagro/use-cases/assets/images/chat/${source}`);
        if (!response.ok()) throw new Error(`Original unavailable: ${source}`);
        await writeFile(path.join(values.out, file), await response.body());
        savedSheets.set(source, file);
      }
      const crop = fragment.replace("xywh=", "").split(",");
      images.push(`<figure><a href="${file}"><svg width="300" height="300" viewBox="${crop.join(" ")}"><image href="${file}" /></svg></a><figcaption>${frame.frameId} · ${frame.width} × ${frame.height}</figcaption></figure>`);
      continue;
    }
    const response = await page.request.get(`${values.url}/app/iagro/use-cases/assets/images/chat/${frame.original}`);
    if (!response.ok()) throw new Error(`Original unavailable: ${frame.original}`);
    const bytes = await response.body();
    await writeFile(path.join(values.out, `${frame.frameId}.png`), bytes);
    images.push(`<figure><a href="${frame.frameId}.png"><img src="${frame.frameId}.png" alt="${frame.frameId}"></a><figcaption>${frame.frameId} · ${frame.width} × ${frame.height}</figcaption></figure>`);
  }
  await writeFile(path.join(values.out, "review.html"), `<!doctype html><meta charset="utf-8"><title>Original portrait review</title><style>body{background:#172031;color:#eee;font:16px system-ui;padding:24px}main{display:flex;flex-wrap:wrap}figure{margin:12px}img{width:300px;background:#303c51}a{color:inherit}</style><h1>Original-resolution portrait review</h1><p>Original bytes; click each thumbnail to inspect at native resolution. Compare the timeline in the canvas editor. Technical metrics do not certify naturalness.</p><main>${images.join("")}</main>`);
  await page.getByLabel("Comparar con base", { exact: false }).check();
  if (values.reduced) await page.getByLabel("Resolución", { exact: true }).selectOption("reduced");
  await page.getByLabel("Ciclo completo con pausas", { exact: false }).check();
  await page.getByRole("button", { name: "Reproducir", exact: true }).click();
  const cycleDuration = await page.evaluate(() => window.__portraitLab.durationMs);
  await page.waitForTimeout(cycleDuration + 250);
  const visibleFrames = await page.locator(".portrait-lab-avatar [data-portrait-src]").evaluateAll(elements => elements.filter(e => getComputedStyle(e).visibility === "visible").length);
  if (visibleFrames !== 1) throw new Error(`Expected exactly one visible avatar frame, got ${visibleFrames}`);
  const running = await page.locator(".portrait-lab-avatar").evaluate(element => element.getAnimations({ subtree: true }).some(animation => animation.playState === "running"));
  if (!running) throw new Error("Avatar image sequence is not playing");
  await page.getByRole("button", { name: "Pausar", exact: true }).click();
  await page.screenshot({ path: path.join(values.out, "editor.png"), fullPage: false });
  await page.getByLabel("Tamaño nativo (1:1)", { exact: true }).check();
  await page.evaluate(id => window.__portraitLab.showFrame(id), report.frames[Math.min(6, report.frames.length - 1)].frameId);
  await page.addStyleTag({ content: ".portrait-lab-image-wrap{height:650px}.portrait-lab-previews figure{min-width:627px}" });
  await page.locator(".portrait-lab-previews").screenshot({ path: path.join(values.out, "native.png") });
  const video = page.video();
  await page.close();
  await rename(await video.path(), path.join(values.out, "playback.webm"));
  console.log(JSON.stringify({ technicalPass: report.technicalPass, resolution: report.resolution, frames: report.frames.length, warnings: report.frames.reduce((n, f) => n + f.warnings.length, 0), visualReviewRequired: true, out: path.resolve(values.out) }));
  if (!report.technicalPass) process.exitCode = 1;
} finally { await browser.close(); }
