import { chromium } from "@playwright/test";
import { writeFile } from "node:fs/promises";

const browser = await chromium.launch({ headless: true });
try {
   const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
   page.setDefaultTimeout(15000);
   const errors = [];
   page.on("pageerror", (error) => errors.push(error.message));
   await page.goto(process.argv[2] ?? "http://127.0.0.1:8080/");
   await page.waitForSelector("canvas");
   await page.waitForTimeout(1500);
   await page.getByRole("button", { name: "Árboles y piedras", exact: true }).click();
   await page.locator("aside").evaluate((element) => { element.scrollTop = 0; });
   await page.screenshot({ path: "docs/environment/rebuild/sandbox-orchard.png" });
   await page.getByRole("button", { name: "Entorno", exact: true }).click();
   const slots = page.getByRole("button", { name: /^Objeto \d+$/ });
   if (await slots.count() !== 5) throw new Error("Environment must load five slots");
   const expected = ["Roca", "Árbol", "Planta de hojas redondeadas", "Planta de hojas largas", "Flores"];
   for (let i = 0; i < expected.length; i++) {
      await page.getByRole("button", { name: `Objeto ${i + 1}`, exact: true }).click();
      const selected = page.getByRole("button", { name: expected[i], exact: true });
      if (await selected.getAttribute("aria-pressed") !== "true") throw new Error(`Wrong slot: ${expected[i]}`);
   }
   if (await page.getByRole("button", { name: "Agregar objeto", exact: true }).count() !== 0) throw new Error("Five-slot limit failed");
   await page.getByRole("button", { name: "Entorno", exact: true }).click();
   await page.locator("aside").evaluate((element) => { element.scrollTop = 0; });
   await page.screenshot({ path: "docs/environment/sandbox-environment.png" });

   // Inspect the actual Fiber renderer state, then capture the same scene from two additional angles.
   const measured = await page.evaluate(async () => {
      const resource = performance.getEntriesByType("resource").find((entry) => /\/@react-three_fiber\.js/.test(entry.name));
      if (!resource) throw new Error("Fiber runtime not found");
      const { _roots } = await import(resource.name);
      const state = _roots.get(document.querySelector("canvas")).store.getState();
      const meshes = [];
      state.scene.traverse((object) => {
         if (object.isInstancedMesh && /^(rock|tree|flowers|round-leaf|long-leaf)/.test(object.name)) {
            meshes.push({ name: object.name, count: object.count, triangles: object.geometry.attributes.position.count / 3 });
         }
      });
      state.camera.position.set(10, 6, 10);
      state.controls.target.set(0, 0.7, 0);
      state.camera.zoom = 110;
      state.controls.update();
      state.camera.updateProjectionMatrix();
      state.invalidate();
      return meshes;
   });
   await page.waitForTimeout(700);
   await page.locator("canvas").screenshot({ path: "docs/environment/environment-front.png" });
   await page.evaluate(async () => {
      const resource = performance.getEntriesByType("resource").find((entry) => /\/@react-three_fiber\.js/.test(entry.name));
      const { _roots } = await import(resource.name);
      const state = _roots.get(document.querySelector("canvas")).store.getState();
      state.camera.position.set(-10, 6, -10);
      state.controls.update();
      state.invalidate();
   });
   await page.waitForTimeout(700);
   await page.locator("canvas").screenshot({ path: "docs/environment/environment-rear.png" });

   await page.getByRole("button", { name: "Objeto 1", exact: true }).click();
   await page.getByRole("button", { name: "Con musgo", exact: true }).click();
   await page.getByRole("button", { name: "Objeto 2", exact: true }).click();
   await page.getByRole("button", { name: "Duraznero", exact: true }).click();
   await page.evaluate(async () => {
      const resource = performance.getEntriesByType("resource").find((entry) => /\/@react-three_fiber\.js/.test(entry.name));
      const { _roots } = await import(resource.name);
      const state = _roots.get(document.querySelector("canvas")).store.getState();
      state.camera.position.set(10, 6, 10);
      state.controls.update();
      state.invalidate();
   });
   await page.waitForTimeout(500);
   await page.locator("canvas").screenshot({ path: "docs/environment/environment-moss-peaches.png" });
   await page.getByRole("button", { name: "Manzano", exact: true }).click();
   await page.waitForTimeout(500);
   await page.locator("canvas").screenshot({ path: "docs/environment/environment-moss-apples.png" });
   await page.getByRole("button", { name: "Objeto 1", exact: true }).click();
   if (await page.getByRole("button", { name: "Con musgo", exact: true }).getAttribute("aria-pressed") !== "true") throw new Error("Moss variant did not persist independently");
   await page.getByRole("button", { name: "Objeto 5", exact: true }).click();
   if (await page.getByText("Variante", { exact: true }).count() !== 0) throw new Error("Variant selector shown for flowers");

   await page.getByRole("button", { name: "Dos gallinas y gallo", exact: true }).click();
   if (await slots.count() !== 3) throw new Error("Flock scenario failed");
   for (const [slot, label] of [[1, "Marrón"], [2, "Blanca"], [3, "Gallo"]]) {
      await page.getByRole("button", { name: `Objeto ${slot}`, exact: true }).click();
      if (await page.getByRole("button", { name: label, exact: true }).getAttribute("aria-pressed") !== "true") throw new Error(`Wrong chicken variant: ${label}`);
   }
   await page.getByRole("button", { name: "Cantar", exact: true }).click();
   await page.getByRole("button", { name: "Blanca", exact: true }).click();
   if (await page.getByRole("button", { name: "Cantar", exact: true }).count() !== 0) throw new Error("Hen cannot crow");
   if (await page.getByRole("button", { name: "Reposo", exact: true }).getAttribute("aria-pressed") !== "true") throw new Error("Incompatible crow state not reset");
   await page.getByRole("button", { name: "Gallina y granjera", exact: true }).click();
   if (await slots.count() !== 2) throw new Error("Farmer scenario failed");
   await page.getByRole("button", { name: "Entorno", exact: true }).click();
   if (await slots.count() !== 5) throw new Error("Environment reload failed");
   const results = { errors, expected, measured, scenarios: [5, 3, 2, 5], variants: { rock: ["plain", "moss"], tree: ["apple", "peach"], chicken: ["brown", "white", "rooster"], independentSlots: true, crowReset: true } };
   await writeFile("docs/environment/review-results.json", JSON.stringify(results, null, 2));
   console.log(JSON.stringify(results));
   if (errors.length) throw new Error("Browser runtime errors detected");
} finally {
   await browser.close();
}
