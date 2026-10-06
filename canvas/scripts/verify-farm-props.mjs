import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';

const origin = process.env.FARM_PROPS_PREVIEW_URL || 'http://127.0.0.1:8081';
const output = new URL('../assets/reconstruction/farm-props/', import.meta.url);
await mkdir(output, { recursive:true });
const browser = await chromium.launch({headless:true});
const page = await browser.newPage({viewport:{width:1100,height:900}});
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const geometry = [];
await page.goto(`${origin}/assets/reconstruction/farm-props/preview.html`);
await page.waitForFunction(() => window.propReview);
for(const variant of ['white-slate','brick-terracotta','soil','straw','eggs']) {
   geometry.push(await page.evaluate(variant => window.propReview.show(variant), variant));
   for(const azimuth of [45,135,225,315]) {
      await page.evaluate(azimuth => window.propReview.view(azimuth), azimuth);
      await page.screenshot({path:new URL(`${variant}-${azimuth}.png`,output).pathname.replace(/^\/(\w:)/,'$1')});
   }
}
await page.setViewportSize({width:1440,height:1000});
await page.goto(origin);
await page.getByRole('button',{name:'Casas',exact:true}).waitFor();
await page.waitForTimeout(1500);
await page.screenshot({path:new URL('houses-sandbox.png',output).pathname.replace(/^\/(\w:)/,'$1')});
await page.getByRole('button',{name:'Nidales',exact:true}).click();
await page.waitForTimeout(1500);
await page.screenshot({path:new URL('nesting-boxes-sandbox.png',output).pathname.replace(/^\/(\w:)/,'$1')});
await page.getByRole('button',{name:'Objeto 3',exact:true}).click();
const size = page.locator('#object-size');
await size.focus(); await size.press('End');
if(await size.inputValue() !== '3') throw new Error('The object size control failed to reach 300%.');
await page.getByRole('button',{name:'Restablecer tamaño realista',exact:true}).click();
if(await size.inputValue() !== '1') throw new Error('Realistic size reset failed.');
await page.getByRole('button',{name:'Nido de paja',exact:true}).click();
if(await page.getByRole('button',{name:'Nido de paja',exact:true}).getAttribute('aria-pressed') !== 'true') throw new Error('Variant selection failed.');
await page.getByRole('button',{name:'Casas',exact:true}).click();
await size.focus(); await size.press('End');
await page.getByRole('button',{name:'Montañas',exact:true}).click();
await page.waitForTimeout(1000);
await page.screenshot({path:new URL('scaled-house-relief.png',output).pathname.replace(/^\/(\w:)/,'$1')});
await browser.close();
const report = {geometry, pageErrors:errors, uiChecks:['scenario switching','per-slot size to 300%','realistic size reset','variant selection','scaled house on relief']};
await writeFile(new URL('verification.json',output),JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
if(errors.length) process.exitCode=1;
