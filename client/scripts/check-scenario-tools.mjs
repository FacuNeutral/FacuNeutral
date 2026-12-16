import { chromium, expect } from '@playwright/test';
const base = process.env.SCENARIO_TOOLS_URL ?? 'http://127.0.0.1:8080';
let database = await (await fetch(`${base}/api/scneraies`)).json();
const browser = await chromium.launch({ headless: true });
try {
   const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
   const errors = [];
   page.on('pageerror', error => errors.push(error.message));
   // Keep this UI check independent of model loading, shaders and GPU availability.
   await page.route('**/app/iagro/use-cases/canvas/Canvas.tsx*', route => route.fulfill({
      contentType: 'application/javascript',
      body: `import { useScenarioControls } from '/app/iagro/use-cases/canvas/state/scenarioControlsStore.ts';
         void useScenarioControls.getState().load();
         export default function Canvas({onLoadingComplete}) {
            queueMicrotask(() => onLoadingComplete?.());
            return null;
         }`,
   }));
   await page.route('**/api/scneraies', async route => {
      if (route.request().method() === 'PUT') database = route.request().postDataJSON();
      await route.fulfill({ json: route.request().method() === 'PUT' ? { ok: true } : database });
   });
   await page.goto(base);
   await page.waitForTimeout(4000);
   if (errors.length) console.log('ROOT_ERRORS', JSON.stringify(errors));
   const selector = page.getByLabel('Perfil de ajustes');
   await expect(selector).toBeVisible({ timeout: 60000 });
   await expect(selector.locator('option')).toHaveCount(5);
   await selector.selectOption('storm');
   const hour = page.getByRole('slider', { name: 'Hora simulada', exact: true });
   await hour.fill('4.25');
   await expect(page.getByRole('status').filter({ hasText: 'Configuración guardada en JSON' })).toBeVisible();
   await selector.selectOption('entities');
   await selector.selectOption('storm');
   await expect(hour).toHaveValue('4.25');
   await page.reload();
   await expect(selector).toBeVisible({ timeout: 60000 });
   await expect(selector).toHaveValue('storm');
   await expect(hour).toHaveValue('4.25');
   await page.screenshot({ path: 'tmp/scenario-tools-desktop.png' });
   await page.setViewportSize({ width: 390, height: 844 });
   await page.reload();
   await page.getByRole('button', { name: 'Mostrar herramientas', exact: true }).click();
   await expect(selector).toBeVisible();
   await page.waitForTimeout(1000);
   await page.screenshot({ path: 'tmp/scenario-tools-mobile.png' });
   console.log(JSON.stringify({ profiles: 5, profileIsolation: true, reloadPersistence: true, desktopAndMobile: true, errors }));
} finally { await browser.close(); }
