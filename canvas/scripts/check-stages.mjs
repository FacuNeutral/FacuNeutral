import { chromium, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const base = process.env.STAGES_URL ?? "http://localhost:8080";
const full = process.argv.includes("--full");
const browser = await chromium.launch({ headless: true });
try {
   const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
   page.setDefaultTimeout(20000);
   const errors = [], modelRequests = [];
   page.on("pageerror", error => errors.push(error.message));
   page.on("request", request => { if (/\.(glb|gltf)(\?|$)/.test(request.url())) modelRequests.push(request.url()); });
   // Exercise autosave and reload with isolated databases, preserving the author's files.
   const databases = {};
   for (const name of ["stages", "entity-profiles", "scneraies"]) {
      databases[name] = await (await fetch(`${base}/api/${name}`)).json();
      await page.route(`**/api/${name}`, async route => {
         if (route.request().method() === "PUT") databases[name] = route.request().postDataJSON();
         await route.fulfill({ json: route.request().method() === "PUT" ? { ok: true } : databases[name] });
      });
   }
   console.log(`Checking stage editor: ${base} (${full ? "functional 3D" : "UI only"})`);
   await page.goto(`${base}/?renderMode=${full ? "functional" : "off"}&effectsMode=full&canvasSection=designer`, { waitUntil: "domcontentloaded" });
   await page.locator('.environment-designer[data-loading="false"]').waitFor({ timeout: 180000 }).catch(async error => {
      console.log(JSON.stringify({ errors, body: (await page.locator("body").innerText()).slice(-5000) }));
      await page.screenshot({ path: ".canvas-test/stages-load-failure.png" });
      throw error;
   });
   await page.getByRole("button", { name: "Comenzar", exact: true }).click();
   const restore = page.getByRole("button", { name: "Mostrar herramientas", exact: true });
   if (await restore.isVisible()) await restore.click();
   await page.getByRole("tab", { name: "Edición de etapa", exact: true }).click();
   await expect(page.getByLabel("Etapa", { exact: true }).locator("option")).toHaveCount(2);
   await expect(page.getByLabel("Etapa", { exact: true })).toHaveValue("running");
   const origin = page.getByLabel("Origen: Niebla", { exact: true });
   await expect(origin).toHaveValue("inherit");
   await origin.selectOption("custom");
   await page.getByLabel("Niebla", { exact: true }).fill("0.25");
   await expect.poll(() => databases.stages.scenarios.system[1].overrides.fog).toBe(.25);
   await origin.selectOption("inherit");
   await expect.poll(() => Object.keys(databases.stages.scenarios.system[1].overrides)).toEqual([]);
   await page.getByRole("tab", { name: "Sucesos", exact: true }).click();
   await page.getByRole("button", { name: "Añadir cambio de ambiente" }).click();
   await expect.poll(() => databases.stages.scenarios.system[1].events.length).toBe(1);
   await page.getByRole("button", { name: "Eliminar suceso" }).click();
   await page.getByRole("tab", { name: "Perfiles", exact: true }).click();
   await page.getByLabel("Velocidad (m/s)", { exact: true }).fill("0.6");
   await expect.poll(() => databases["entity-profiles"].profiles.bird.speed).toBe(.6);
   await page.getByRole("tab", { name: "Colisiones", exact: true }).click();
   await page.getByLabel("Ver mallas rojas de colisión").check();
   if (full) await page.waitForTimeout(8000);
   await mkdir(".canvas-test", { recursive: true });
   await page.screenshot({ path: `.canvas-test/stages-${full ? "live" : "editor"}.png` });
   if (!full) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.screenshot({ path: ".canvas-test/stages-mobile.png" });
      expect(modelRequests).toHaveLength(0);
   }
   expect(errors).toEqual([]);
   console.log(JSON.stringify({ full, stageCount: 2, inheritance: true, eventEditing: true, profileSaving: true, colliderToggle: true, errors }));
} finally { await browser.close(); }
