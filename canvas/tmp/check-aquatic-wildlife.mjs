import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ headless: true });
try {
 const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
 const errors = [];
 page.on('pageerror', e => errors.push(e.message));
 await page.goto('http://127.0.0.1:8083');
 await page.getByRole('button', { name: 'Editar escenario', exact: true }).click();
 await page.getByRole('combobox', { name: 'Escenario', exact: true }).selectOption('main-3');
 await page.waitForTimeout(1800);
 await page.evaluate(async () => {
  const urls = performance.getEntriesByType('resource').map(e => e.name);
  const { useEditorStore } = await import(urls.filter(u => u.includes('/src/zustand/editor/editor.store.ts')).at(-1));
  const state = useEditorStore.getState();
  const scene = state.db.scenarios.find(s => s.id === state.scenarioId);
  const { createMiniLake } = await import('/src/application/canvas/scene/terrain/modularTilePresets.ts');
  state.patchScenario({ terrainCells: createMiniLake(scene, 0, 0, 3, 17) });
 });
 await page.waitForTimeout(600);
 const result = await page.evaluate(async () => {
  const urls = performance.getEntriesByType('resource').map(e => e.name);
  const fiber = await import(urls.find(u => u.includes('/@react-three_fiber.js')));
  const root = fiber._roots.get(document.querySelector('.editor-viewport canvas')).store.getState();
  const wildlife = root.scene.getObjectByName('aquatic-wildlife');
  const fish = wildlife.children[0], frogs = wildlife.children[1];
  const position = Array.from(frogs.instanceMatrix.array).slice(12, 15);
  root.controls.target.set(...position);
  root.camera.position.set(position[0] + 4, position[1] + 7, position[2] + 5);
  root.camera.zoom = 180;
  root.camera.updateProjectionMatrix();
  root.controls.update();
  return { fish: fish.count, frogs: frogs.count, before: Array.from(fish.instanceMatrix.array) };
 });
 await page.waitForTimeout(900);
 await page.screenshot({ path: 'artifacts/aquatic-wildlife-river.png' });
 const moved = await page.evaluate(async before => {
  const urls = performance.getEntriesByType('resource').map(e => e.name);
  const fiber = await import(urls.find(u => u.includes('/@react-three_fiber.js')));
  const root = fiber._roots.get(document.querySelector('.editor-viewport canvas')).store.getState();
  const wildlife = root.scene.getObjectByName('aquatic-wildlife');
  const fish = wildlife.children[0], frogs = wildlife.children[1];
  const p = Array.from(frogs.instanceMatrix.array).slice(28, 31);
  root.controls.target.set(...p);
  root.camera.position.set(p[0] + 4, p[1] + 7, p[2] + 5);
  root.controls.update();
  return fish.instanceMatrix.array.some((n, i) => n !== before[i]);
 }, result.before);
 await page.waitForTimeout(400);
 await page.screenshot({ path: 'artifacts/aquatic-wildlife-lake.png' });
 await page.evaluate(async () => {
  const urls = performance.getEntriesByType('resource').map(e => e.name);
  const fiber = await import(urls.find(u => u.includes('/@react-three_fiber.js')));
  const root = fiber._roots.get(document.querySelector('.editor-viewport canvas')).store.getState();
  const fish = root.scene.getObjectByName('aquatic-wildlife').children[0];
  const p = Array.from(fish.instanceMatrix.array).slice(12, 15);
  root.controls.target.set(...p);
  root.camera.position.set(p[0] + 4, p[1] + 7, p[2] + 5);
  root.controls.update();
 });
 await page.waitForTimeout(400);
 await page.screenshot({ path: 'artifacts/aquatic-wildlife-fish.png' });
 assert.equal(result.frogs, 2); assert.ok(result.fish > 0 && result.fish <= 11); assert.ok(moved); assert.deepEqual(errors, []);
 console.log(JSON.stringify({ fish: result.fish, frogs: result.frogs, swimming: moved, errors }));
} finally { await browser.close(); }
