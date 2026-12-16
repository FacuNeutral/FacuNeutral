import { chromium } from "@playwright/test";
import { writeFile } from "node:fs/promises";

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
try {
   await page.goto(process.argv[2] ?? "http://127.0.0.1:8080/");
   await page.waitForSelector("canvas");
   await page.waitForTimeout(1000);
   await page.locator("aside").evaluate((element) => { element.scrollTop = 0; });
   await page.screenshot({ path: "docs/environment/rebuild/sandbox-orchard.png" });
   const measured = [];
   for (const name of ["tree-apple", "tree-peach", "rock", "rock-moss"]) {
      for (const azimuth of [0, 90, 180, 270]) {
         const result = await page.evaluate(async ({ name, azimuth }) => {
            const resource = performance.getEntriesByType("resource").find((entry) => /\/@react-three_fiber\.js/.test(entry.name));
            const { _roots } = await import(resource.name);
            const state = _roots.get(document.querySelector("canvas")).store.getState();
            const { Color, Matrix4, Vector3 } = await import('/node_modules/.vite/deps/three.js');
            state.scene.background = new Color('#f4f3ef');
            let model;
            state.scene.traverse((object) => {
               if (object.isMesh) {
                  object.visible = object.name === `${name}-instances`;
                  if (object.visible) model = object;
               }
            });
            if (!model) throw new Error(`Missing ${name}`);
            const matrix = new Matrix4();
            model.getMatrixAt(0, matrix);
            const target = new Vector3().setFromMatrixPosition(matrix);
            const tree = name.startsWith('tree');
            target.y += tree ? 1.7 : 0.45;
            state.controls.target.copy(target);
            const angle = azimuth * Math.PI / 180;
            state.camera.position.set(target.x + Math.sin(angle) * 8, target.y + 1.6, target.z + Math.cos(angle) * 8);
            state.camera.zoom = tree ? 175 : 340;
            state.controls.update();
            state.camera.updateProjectionMatrix();
            state.invalidate();
            return { name, triangles: model.geometry.attributes.position.count / 3, instances: model.count,
               dimensions: model.geometry.boundingBox.getSize(new Vector3()).toArray() };
         }, { name, azimuth });
         if (azimuth === 0) measured.push(result);
         await page.waitForTimeout(200);
         await page.locator('canvas').screenshot({ path: `docs/environment/rebuild/${name}-${azimuth}.png`, timeout: 15000 });
      }
   }
   await writeFile('docs/environment/rebuild/render-results.json', JSON.stringify({ errors, measured, azimuths: [0, 90, 180, 270] }, null, 2));
   console.log(JSON.stringify({ errors, measured }));
   if (errors.length) throw new Error('Browser errors');
} finally { await browser.close(); }
