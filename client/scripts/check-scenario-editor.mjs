import { chromium, expect } from '@playwright/test';
const base = process.env.EDITOR_URL ?? 'http://127.0.0.1:8092';
let database = await (await fetch(`${base}/api/scenarios`)).json();
for (const scene of database.scenarios.slice(1)) scene.objects = [];
let saves = 0;
const browser = await chromium.launch({ headless: true });
try {
   const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
   const errors = [];
   page.on('pageerror', (error) => errors.push(error.message));
   await page.route('**/api/scenarios', async (route) => {
      if (route.request().method() === 'PUT') { database = route.request().postDataJSON(); saves++; }
      await route.fulfill({ json: route.request().method() === 'PUT' ? { ok: true } : database });
   });
   const persisted = (id = 'testing') => database.scenarios.find((scene) => scene.id === id).objects[0];
   const state = () => page.evaluate(async () => {
      const storeUrl = performance.getEntriesByType('resource').map((entry) => entry.name).filter((url) => url.includes('/app/iagro/use-cases/zustand/editor/editor.store.ts')).at(-1);
   const { useEditorStore } = await import(storeUrl);
      const { selectedId, draft, past, future, scenarioId } = useEditorStore.getState();
      return { selectedId, draft, past: past.length, future: future.length, scenarioId };
   });
   const project = (point) => page.evaluate(async (point) => {
      const urls = performance.getEntriesByType('resource').map((entry) => entry.name);
      const fiberUrl = urls.find((url) => url.includes('/@react-three_fiber.js'));
      const threeUrl = urls.find((url) => /\/three.js\?/.test(url));
      const fiber = await import(fiberUrl), three = await import(threeUrl);
      const canvas = document.querySelector('canvas');
      const root = fiber._roots.get(canvas).store.getState();
      const projected = new three.Vector3(...point).project(root.camera), rect = canvas.getBoundingClientRect();
      return [rect.x + (projected.x + 1) * rect.width / 2, rect.y + (1 - projected.y) * rect.height / 2];
   }, point);
   const clickWorld = async (point) => page.mouse.click(...await project(point));
   await page.goto(base);
   await page.getByRole('button', { name: 'Editar escenario', exact: true }).click();
   await expect(page.locator('aside select').first().locator('option')).toHaveCount(4);
   await page.locator('aside select').first().selectOption('testing');
   await page.locator('aside select').nth(1).selectOption('cube');
   await page.getByRole('button', { name: 'Cubo', exact: true }).click();
   await page.mouse.move(530, 540); await page.mouse.click(530, 540);
   await expect.poll(() => saves).toBe(1);
   expect(persisted().object).toBe('cube');
   await expect(page.getByRole('button', { name: 'Girar derecha 45°', exact: true })).toBeVisible();
   const old = [...persisted().position];
   const arrow = await project([old[0] + 1.5, old[1], old[2]]);
   const destination = await project([old[0] + 4.5, old[1], old[2]]);
   await page.mouse.move(...arrow); await page.mouse.down();
   await page.mouse.move(...destination, { steps: 12 }); await page.mouse.up();
   await expect.poll(() => saves).toBe(2);
   expect(persisted().position[0]).toBeCloseTo(old[0] + 3);
   expect(persisted().position[2]).toBe(old[2]);
   await page.getByRole('button', { name: 'Girar derecha 45°', exact: true }).click();
   await expect.poll(() => persisted().rotation).toBe(45);
   await page.mouse.move(500, 500); await page.mouse.wheel(0, 100);
   await expect.poll(() => persisted().rotation).toBe(90);
   await page.getByRole('heading', { name: 'Edición de escenarios' }).click();
   await page.keyboard.press('Control+z');
   await expect.poll(() => persisted().rotation).toBe(45);
   await page.keyboard.press('Control+Shift+z');
   await expect.poll(() => persisted().rotation).toBe(90);
   await page.keyboard.press('Escape'); expect((await state()).selectedId).toBeNull();
   await page.keyboard.down('Control'); await clickWorld([persisted().position[0], 0.5, persisted().position[2]]); await page.keyboard.up('Control');
   await expect.poll(async () => (await state()).selectedId).toBe(persisted().id);
   await clickWorld([-6, 0, -6]); expect((await state()).selectedId).toBeNull();
   await page.getByRole('button', { name: 'Cubo · 1', exact: true }).click();
   await page.locator('aside select').first().dispatchEvent('pointerdown');
   expect((await state()).selectedId).toBeNull();
   await page.getByRole('button', { name: 'Cubo · 1', exact: true }).click();
   await page.getByLabel('Movimiento libre (permite colisiones)').check();
   await expect.poll(() => persisted().free).toBe(true);
   await page.getByRole('heading', { name: 'Edición de escenarios' }).click();
   await page.keyboard.press('Delete'); await expect.poll(() => persisted()).toBeUndefined();
   await page.keyboard.press('Control+z'); await expect.poll(() => persisted()?.free).toBe(true);
   await page.locator('aside select').first().selectOption('main-4');
   expect((await state()).selectedId).toBeNull();
   await page.getByRole('button', { name: 'Estructuras', exact: true }).click();
   await page.getByRole('button', { name: 'Cerca', exact: true }).click();
   await page.waitForTimeout(1000);
   const fenceGround = await project([6, 0, 6]);
   await page.mouse.move(...fenceGround); await page.mouse.click(...fenceGround);
   await expect.poll(() => persisted('main-4')?.object).toBe('enclosure');
   await page.mouse.move(500, 500); await page.mouse.wheel(0, 100);
   await expect.poll(() => persisted('main-4').rotation).toBe(90);
   await expect(page.getByRole('button', { name: 'Girar derecha 90°', exact: true })).toBeVisible();
   await page.screenshot({ path: 'docs/scenario-editor-gizmo.png' });
   expect(errors).toEqual([]);
   console.log('PASS: previews, axis gizmo drag, 45° buttons/wheel, 90° structures, deselection, Ctrl + click, undo/redo, deletion and autosave. All database writes intercepted.');
} finally { await browser.close(); }


