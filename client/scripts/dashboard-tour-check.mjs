import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const json = async relative => JSON.parse(await readFile(new URL(relative, import.meta.url), "utf8"));
const [story, tour] = await Promise.all([
   json("../app/iagro/use-cases/canvas/data/environment-story.json"),
   json("../app/iagro/use-cases/dashboard/config/dashboard-tour.json"),
]);
const url = new URL("/", process.argv[2] ?? "http://127.0.0.1:8081");
url.search = "renderMode=off&canvasSection=designer";
const browser = await chromium.launch();
const jobs = story.scenarios.flatMap(scenario => ["phone", "tablet"].map(size => ({ scenario, size })));
const routes = new Map();

async function checkScenario({ scenario, size }) {
   const page = await browser.newPage({ viewport: { width: 1450, height: 920 }, reducedMotion: "reduce", serviceWorkers: "block" });
   await page.addInitScript(() => {
      const key = "poultry-track:automatic-guide";
      if (localStorage.getItem(key) === null) localStorage.setItem(key, "off");
   });
   // Scenario selection updates the local store. Keep test selections out of the saved file.
   await page.route("**/api/scneraies", route => route.request().method() === "PUT"
      ? route.fulfill({ json: { ok: true } }) : route.continue());
   page.setDefaultTimeout(30000);
   const failures = [];
   page.on("pageerror", error => failures.push(error.message));
   page.on("console", message => {
      if (message.text().startsWith("App tour:")) failures.push(message.text());
   });
   page.on("request", request => {
      if (/\.(glb|gltf|ktx2|hdr)(\?|$)|\/assets\/textures\//i.test(request.url())) failures.push(request.url());
   });
   try {
      await page.goto(url.href);
      const root = page.locator(".farm-dashboard");
      const guide = root.locator(".farm-tour-overlay");
      const content = root.locator("[data-tour-page]");
      const toggle = page.getByRole("button", { name: "Guía automática" });
      await root.waitFor();
      assert.equal(await root.locator("[data-tour-toggle]").count(), 0);
      if (size === "tablet") await page.getByRole("button", { name: "Cambiar a tablet" }).click();
      assert.ok(await root.evaluate((node, tablet) => tablet ? node.clientWidth > 650 : node.clientWidth < 430, size === "tablet"));

      await root.evaluate(node => {
         window.guideTrace = [];
         const observer = new MutationObserver(events => {
            if (!events.some(event => event.attributeName === "data-tour-cue-index")) return;
            const { tourCue, tourCueIndex } = node.dataset;
            const stage = node.querySelector("[data-tour-stage]").dataset.tourStage;
            const last = window.guideTrace.at(-1);
            if (!tourCue || (last?.stage === stage && last.index === tourCueIndex)) return;
            const content = node.querySelector("[data-tour-page]");
            const scroll = node.querySelector(".farm-scroll");
            window.guideTrace.push({ stage, index: tourCueIndex, target: tourCue, page: content.dataset.tourPage,
               area: content.dataset.tourArea, scroll: scroll.scrollTop });
         });
         observer.observe(node, { attributes: true, attributeFilter: ["data-tour-cue-index"] });
      });

      const selectScenario = id => page.locator(`[data-scenario-option="${id}"]`).click();
      if (scenario.id !== story.initialScenarioId) await selectScenario(scenario.id);
      await toggle.click();

      const readScroll = () => root.locator(".farm-scroll").evaluate(element => element.scrollTop);
      for (const [index, stage] of scenario.steps.entries()) {
         const id = `${scenario.id}/${stage.id}`;
         try {
            const priorScroll = await readScroll();
            if (index > 0) {
               await page.evaluate(() => { window.guideTrace = []; });
               await page.locator(".story-stage-dot").nth(index).click();
            }
            await page.waitForFunction(stage => window.guideTrace.some(cue => cue.stage === stage), id);
            await page.waitForFunction(() => ["complete", "unavailable"].includes(document.querySelector(".farm-tour-overlay").dataset.status));
            const trace = await page.evaluate(stage => window.guideTrace.filter(cue => cue.stage === stage), id);
            assert.equal(await guide.getAttribute("data-status"), "complete");
            assert.deepEqual(trace.map(entry => entry.target), tour.scenarios[scenario.id].steps[stage.id].map(cue => cue.target));
            if (index === 0) assert.equal(trace[0].page, "overview");
            if (id === "supplies/respond") {
               assert.equal(trace[0].scroll, priorScroll);
               if (size === "phone") assert.ok(priorScroll > 0, "The reserves highlight should have scrolled the phone");
            }
            if (scenario.id === "entities") {
               const camera = stage.id === "respond" ? "camera-first" : "camera-last";
               assert.equal(await root.locator(`[data-tour-target~=${camera}]`).getAttribute("aria-pressed"), "true");
               if (index > 0) assert.equal(trace[0].area, "entities");
            }
            const state = { trace: trace.map(({ page, area }) => [page, area]), end: [await content.getAttribute("data-tour-page"), await content.getAttribute("data-tour-area")] };
            if (routes.has(id)) assert.deepEqual(state, routes.get(id));
            else routes.set(id, state);
            console.log(`${size} ${id} · ${trace.length} cues`);
         } catch (error) {
            throw new Error(`${size} ${id}`, { cause: error });
         }
      }

      if (scenario.id === "supplies") {
         const stageFor = index => page.locator(".story-stage-dot").nth(index);
         await root.locator("[data-tour-target=nav-settings]").click();
         assert.equal(await content.getAttribute("data-tour-page"), "settings");
         await stageFor(0).click();
         await page.waitForFunction(() => window.guideTrace.some(cue => cue.stage === "supplies/detect"
            && cue.target === "overview-low-reserves" && cue.page === "overview" && cue.area === "system" && cue.scroll === 0));

         await selectScenario("entities");
         await page.waitForFunction(() => document.querySelector(".farm-dashboard").dataset.tourCue === "camera-last");
         await root.locator("[data-tour-target=nav-devices]").click();
         assert.equal(await guide.getAttribute("data-status"), "waiting");
         assert.equal(await content.getAttribute("data-tour-page"), "devices");
         const hand = root.locator(".farm-tour-hand");
         const parked = await hand.evaluate(element => element.style.transform);
         const search = root.getByRole("searchbox");
         await search.fill("cam");
         await search.press("End");
         await page.waitForTimeout(tour.timing.operatorIdleMs + 150);
         assert.equal(await content.getAttribute("data-tour-page"), "devices");
         assert.equal(await hand.evaluate(element => element.style.transform), parked);
         await search.blur();
         await page.waitForFunction(() => document.querySelector("[data-tour-page]").dataset.tourArea === "entities");
         await page.waitForFunction(() => document.querySelector("[data-tour-target~=camera-last]").getAttribute("aria-pressed") === "true");

         await stageFor(1).click();
         await page.waitForFunction(() => document.querySelector(".farm-dashboard").dataset.tourCue === "camera-scan");
         const bounds = await root.locator(".farm-scroll").boundingBox();
         await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
         await page.mouse.wheel(0, 120);
         await page.waitForFunction(() => document.querySelector(".farm-tour-overlay").dataset.status === "waiting");
         await toggle.click();
         assert.equal(await toggle.getAttribute("aria-pressed"), "false");
         await root.locator("[data-tour-target=nav-settings]").click();
         await stageFor(2).click();
         assert.equal(await content.getAttribute("data-tour-page"), "settings");
         assert.equal(await guide.getAttribute("data-status"), "disabled");
         await page.reload();
         await toggle.waitFor();
         assert.equal(await toggle.getAttribute("aria-pressed"), "false");
         await toggle.click();
         assert.equal(await toggle.getAttribute("aria-pressed"), "true");
      }

      assert.equal(await page.locator("canvas").count(), 0);
      assert.deepEqual(failures, []);
   } finally {
      if (failures.length) console.error(failures);
      await page.close();
   }
}

try {
   const errors = [];
   await Promise.all(Array.from({ length: 4 }, async () => {
      for (let job; (job = jobs.shift());) {
         try { await checkScenario(job); }
         catch (error) { errors.push(error); }
      }
   }));
   if (errors.length) throw new AggregateError(errors, "App tour checks failed");
} finally {
   await browser.close();
}
