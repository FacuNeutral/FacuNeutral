import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
const browser = await chromium.launch({ headless: true });
try {
   const page = await browser.newPage({ viewport: { width: 1550, height: 1000 } });
   page.setDefaultTimeout(20000);
   const errors = [];
   page.on('pageerror', error => errors.push(error.message));
   const database = JSON.parse(readFileSync('app/iagro/use-cases/canvas/data/scenarios.json', 'utf8'));
   await page.route('**/api/scenarios', route => route.fulfill({ json: database }));
   await page.goto(process.env.EDITOR_URL ?? 'http://127.0.0.1:8082');
   const edit = page.getByRole('button', { name: 'Editar escenario', exact: true });
   if (await edit.isVisible()) await edit.click();
   await page.getByRole('button', { name: 'Terreno', exact: true }).click();
   await page.getByRole('combobox', { name: 'Tile modular', exact: true }).selectOption('tomatoes');
   await page.getByRole('combobox', { name: 'Estado de vegetación' }).selectOption('3');
   await page.waitForTimeout(1300);
   await page.screenshot({ path: 'artifacts/vegetation-editor.png' });
   await page.evaluate(async () => {
      const { useEditorStore } = await import('/app/iagro/use-cases/zustand/editor/editor.store.ts');
      useEditorStore.getState().selectScenario('testing');
      useEditorStore.getState().patchScenario({ objects: [], terrainCells: {}, tiles: 4, stoneBorder: false, terrainStyle: 'classic' });
   });
   const preview = page.locator('[aria-label="Vista 3D de la pieza modular"]');
   await preview.evaluate(el => { el.style.height = '520px'; el.closest('aside').style.width = '760px'; el.closest('aside').style.minWidth = '760px'; });
   const types = ['tall-grass', 'tomatoes', 'wheat', 'meadow', 'sunflowers', 'daisies', 'dandelions', 'seed-heads', 'cosmos', 'blue-flowers', 'clover', 'flower-spikes', 'poppies'];
   for (const type of types) {
      await page.getByRole('combobox', { name: 'Tile modular', exact: true }).selectOption(type);
      const stages = ['tall-grass', 'tomatoes', 'wheat'].includes(type) ? 4 : 1;
      if (stages === 1 && await page.getByRole('combobox', { name: 'Estado de vegetación' }).count()) throw Error('Flowers expose growth control');
      for (let stage = 0; stage < stages; stage++) {
         if (stages > 1) await page.getByRole('combobox', { name: 'Estado de vegetación' }).selectOption(String(stage));
         await page.waitForTimeout(120);
         const count = await page.evaluate(async () => {
            const urls = performance.getEntriesByType('resource').map(e => e.name);
            const fiber = await import(urls.find(u => u.includes('/@react-three_fiber.js')));
            const root = fiber._roots.get(document.querySelector('[aria-label="Vista 3D de la pieza modular"] canvas')).store.getState();
            root.camera.zoom = 180; root.camera.updateProjectionMatrix(); root.invalidate();
            let count = 0;
            root.scene.getObjectByName('terrain-vegetation')?.traverse(n => { if (n.isInstancedMesh) count += n.count; });
            return count;
         });
         if (!count) throw Error(`Missing vegetation: ${type}/${stage}`);
         await page.waitForTimeout(100);
         await preview.screenshot({ path: `artifacts/vegetation-${type}-${stage}.png` });
      }
   }
   await preview.evaluate(el => { el.style.height = '230px'; el.closest('aside').style.width = ''; el.closest('aside').style.minWidth = ''; });
   await page.evaluate(async () => {
      const { useEditorStore } = await import('/app/iagro/use-cases/zustand/editor/editor.store.ts');
      const store = useEditorStore.getState();
      store.set({ terrainTool: 'paint', terrainPreset: 'tall-grass', terrainGrowth: 2 });
      useEditorStore.getState().applyTerrain(['-1,-1']);
      store.set({ terrainPreset: 'tomatoes', terrainGrowth: 3 });
      useEditorStore.getState().applyTerrain(['0,-1']);
      store.set({ terrainPreset: 'wheat', terrainGrowth: 3 });
      useEditorStore.getState().applyTerrain(['-1,0']);
      store.set({ terrainPreset: 'meadow' });
      useEditorStore.getState().applyTerrain(['0,0']);
      useEditorStore.getState().undo();
      useEditorStore.getState().redo();
      store.set({ cameraRevision: store.cameraRevision + 1 });
   });
   await page.waitForTimeout(700);
   const painted = await page.evaluate(async () => {
      const urls = performance.getEntriesByType('resource').map(e => e.name);
      const fiber = await import(urls.find(u => u.includes('/@react-three_fiber.js')));
      const root = fiber._roots.get(document.querySelector('.editor-viewport canvas')).store.getState();
      const names = [];
      root.scene.traverse(node => { if (node.isInstancedMesh && node.name.startsWith('vegetation-') && node.count) names.push(node.name); });
      return names;
   });
   for (const name of ['vegetation-tall-grass-2', 'vegetation-tomatoes-3', 'vegetation-wheat-3', 'vegetation-sunflowers-0']) {
      if (!painted.includes(name)) throw Error(`Painted map missing ${name}`);
   }
   await page.screenshot({ path: 'artifacts/vegetation-painted-map.png' });
   console.log(JSON.stringify({ types: types.length, previews: 22, paintedBatches: painted.length, errors }));
   if (errors.length) throw Error('Browser errors');
} finally { await browser.close(); }
