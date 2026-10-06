import { chromium } from '../../canvas/node_modules/@playwright/test/index.mjs';
import { writeFile } from 'node:fs/promises';
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1000, height: 1000 } });
const errors = [], measurements = [];
page.on('pageerror', error => errors.push(error.message));
await page.goto('http://127.0.0.1:5182/assets/reconstruction/supply-systems/preview.html');
await page.waitForFunction(() => window.supplyReview?.measure);
const path = file => new URL(file, import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
for (const variant of ['water', 'corn']) {
   for (const part of ['assembly', 'tank', 'container']) {
      await page.evaluate(state => window.supplyReview.show(state), { variant, part, level: 0.7, azimuth: 45 });
      await page.waitForTimeout(1200);
      measurements.push({ variant, part, data: await page.evaluate(() => window.supplyReview.measure()) });
      await page.screenshot({ path: path(`${variant}-${part}.png`) });
   }
   for (const azimuth of [135, 225, 315]) {
      await page.evaluate(state => window.supplyReview.show(state), { variant, part: 'assembly', level: 0.7, azimuth });
      await page.waitForTimeout(1000);
      await page.screenshot({ path: path(`${variant}-assembly-${azimuth}.png`) });
   }
   await page.evaluate(state => window.supplyReview.show(state), { variant, part: 'assembly', level: 0, azimuth: 45 });
   await page.waitForTimeout(1600);
   await page.screenshot({ path: path(`${variant}-assembly-empty.png`) });
}
await browser.close();
await writeFile(path('render-evidence.json'), JSON.stringify({ errors, measurements }, null, 2));
if (errors.length) throw new Error(errors.join('\n'));
console.log('Separate parts, empty states and four orbit views captured.');
