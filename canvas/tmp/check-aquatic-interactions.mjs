import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ headless: true });
try {
 const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
 const errors = [];
 page.on('pageerror', e => errors.push(e.message));
 await page.route('**/api/scenarios', async route => {
  if (route.request().method() === 'PUT') await route.fulfill({ json: { ok: true } });
  else await route.continue();
 });
 await page.goto(process.env.EDITOR_URL ?? 'http://127.0.0.1:8083');
 await expect(page.getByRole('heading', { name: 'Edición de escenarios', exact: true })).toBeVisible();
 await expect(page.getByRole('combobox', { name: 'Escenario', exact: true })).toHaveValue('main-3');
 await expect(page.getByRole('combobox', { name: 'Escenario', exact: true }).locator('option:checked')).toHaveText('Escenario real');
 await page.getByRole('button', { name: 'Terreno', exact: true }).click();
 await page.getByRole('combobox', { name: 'Fauna del minilago', exact: true }).selectOption('fish');
 await page.evaluate(async () => {
  const urls = performance.getEntriesByType('resource').map(e => e.name);
  const { useEditorStore } = await import(urls.filter(u => u.includes('/src/zustand/editor/editor.store.ts')).at(-1));
  const state = useEditorStore.getState();
  const saved = state.db.scenarios.find(s => s.id === state.scenarioId);
  const end = -Math.floor(saved.tiles / 2) + saved.tiles - 1;
  const scene = { ...saved, terrainCells: Object.fromEntries(Object.entries(saved.terrainCells ?? {}).filter(([key, cell]) =>
   cell.waterLevel === undefined || Number(key.split(',')[1]) >= end - 5)) };
  const { createMiniLake } = await import('/src/application/canvas/scene/terrain/modularTilePresets.ts');
  let terrainCells = createMiniLake(scene, 0, 0, 3, 17, 'frog');
  terrainCells = createMiniLake({ ...scene, terrainCells }, -8, 0, 3, 91, 'empty');
  terrainCells = createMiniLake({ ...scene, terrainCells }, 8, 0, 3, 53, 'fish');
  state.patchScenario({ terrainCells });
 });
 await page.waitForTimeout(1000);
 const setup = await page.evaluate(async () => {
  const urls = performance.getEntriesByType('resource').map(e => e.name);
  const fiber = await import(urls.find(u => u.includes('/@react-three_fiber.js')));
  const root = fiber._roots.get(document.querySelector('.editor-viewport canvas')).store.getState();
  const terrain = root.scene.getObjectByName('illustrated-terrain');
  const frogs = terrain.getObjectByName('hopping-frogs'), jumpers = terrain.getObjectByName('coastal-jumping-fish');
  root.setFrameloop('never');
  const p = Array.from(frogs.instanceMatrix.array).slice(12, 15);
  root.controls.target.set(...p); root.camera.position.set(p[0] + 4, p[1] + 7, p[2] + 5);
  root.camera.zoom = 240; root.camera.updateProjectionMatrix(); root.controls.update(); root.advance(root.clock.elapsedTime);
  return { frogs: frogs.count, jumpers: jumpers.count,
   coloredFrogs: ['teal', 'amber'].map(v => terrain.getObjectByName(`hopping-frogs-${v}`).count),
   ornaments: ['flower', 'pistil'].map(v => terrain.getObjectByName(`water-plants-${v}`).count),
   leafTexture: terrain.getObjectByName('water-plants-cut').material.map.image.width,
   variants: ['cut', 'round', 'weed'].map(v => terrain.getObjectByName(`water-plants-${v}`).count) };
 });
 await page.screenshot({ path: 'artifacts/frog-yellow-platforms.png' });
 const hopping = await page.evaluate(async () => {
  const urls = performance.getEntriesByType('resource').map(e => e.name);
  const fiber = await import(urls.find(u => u.includes('/@react-three_fiber.js')));
  const root = fiber._roots.get(document.querySelector('.editor-viewport canvas')).store.getState();
  const frogs = root.scene.getObjectByName('hopping-frogs');
  const initialY = frogs.instanceMatrix.array[13];
  let maximum = initialY;
  for (let i = 0; i < 300; i++) {
   root.advance(root.clock.elapsedTime + 0.05);
   maximum = Math.max(maximum, frogs.instanceMatrix.array[13]);
   if (maximum > initialY + 0.32) break;
  }
  return { initialY, maximum };
 });
 await page.screenshot({ path: 'artifacts/frog-platform-hop.png' });
 const breaching = await page.evaluate(async () => {
  const urls = performance.getEntriesByType('resource').map(e => e.name);
  const fiber = await import(urls.find(u => u.includes('/@react-three_fiber.js')));
  const root = fiber._roots.get(document.querySelector('.editor-viewport canvas')).store.getState();
  const fish = root.scene.getObjectByName('coastal-jumping-fish');
  let highest = -100, index = 0;
  for (let i = 0; i < 300; i++) {
   root.advance(root.clock.elapsedTime + 0.05);
   for (let n = 0; n < fish.count; n++) if (fish.instanceMatrix.array[n * 16 + 13] > highest) {
    highest = fish.instanceMatrix.array[n * 16 + 13]; index = n;
   }
   if (highest > 0.3) break;
  }
  const p = Array.from(fish.instanceMatrix.array).slice(index * 16 + 12, index * 16 + 15);
  root.controls.target.set(...p); root.camera.position.set(p[0] + 4, p[1] + 7, p[2] + 5);
  root.controls.update(); root.advance(root.clock.elapsedTime);
  return highest;
 });
 await page.screenshot({ path: 'artifacts/clownfish-coastal-jump.png' });
 for (const name of ['water-plants-flower', 'hopping-frogs-teal', 'hopping-frogs-amber']) {
  await page.evaluate(async name => {
   const urls = performance.getEntriesByType('resource').map(e => e.name);
   const fiber = await import(urls.find(u => u.includes('/@react-three_fiber.js')));
   const root = fiber._roots.get(document.querySelector('.editor-viewport canvas')).store.getState();
   const mesh = root.scene.getObjectByName(name), p = Array.from(mesh.instanceMatrix.array).slice(12, 15);
   root.controls.target.set(...p); root.camera.position.set(p[0] + 4, p[1] + 7, p[2] + 5);
   root.camera.zoom = name === 'water-plants-flower' ? 400 : 240;
   root.camera.updateProjectionMatrix(); root.controls.update(); root.advance(root.clock.elapsedTime);
  }, name);
  await page.screenshot({ path: `artifacts/${name}.png` });
 }
 assert.equal(setup.frogs, 2); assert.equal(setup.jumpers, 3); assert.ok(setup.variants.every(n => n > 0));
 assert.deepEqual(setup.coloredFrogs, [1, 1]); assert.ok(setup.ornaments.every(n => n > 0)); assert.equal(setup.leafTexture, 128);
 assert.ok(hopping.maximum > hopping.initialY + 0.3); assert.ok(breaching > 0.3); assert.deepEqual(errors, []);
 console.log(JSON.stringify({ ...setup, hopping, breaching, errors }));
} finally { await browser.close(); }
