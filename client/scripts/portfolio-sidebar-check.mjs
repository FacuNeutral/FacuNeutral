import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";

const url = new URL("/", process.argv[2] ?? "http://127.0.0.1:8081");
url.search = "renderMode=off&portfolio=iagro";
const browser = await chromium.launch();
try {
   const page = await browser.newPage({ viewport: { width: 1450, height: 920 }, reducedMotion: "reduce", serviceWorkers: "block" });
   await page.addInitScript(() => localStorage.setItem("poultry-track:automatic-guide", "off"));
   const legacyProject = new URL(url);
   legacyProject.searchParams.set("portfolio", "poultry-track");
   legacyProject.hash = "architecture";
   await page.goto(legacyProject.href);
   await expect(page).toHaveURL(url.href + "#architecture");
   await page.goto(url.href);
   const favicon = page.locator('link[rel="icon"]');
   await expect(favicon).toHaveAttribute("href", /\/favicon\.png$/);
   const sidebar = page.getByRole("navigation", { name: "Proyectos del portafolio" });
   const summary = page.locator("#summary");
   await expect(summary.getByRole("heading", { name: "Iagro" })).toBeInViewport();
   await expect(summary.locator(".portfolio-hero-summary")).not.toBeEmpty();
   await expect(summary.getByRole("link", { name: "Ver demostración" })).toBeVisible();
   const item = sidebar.getByRole("link", { name: "Propuesta de negocio" });
   const width = () => sidebar.evaluate(element => element.getBoundingClientRect().width);
   const collapsed = await width();
   const catalog = sidebar.getByRole("list", { name: "Catálogo de proyectos" });
   const sidebarName = sidebar.locator(".canvas-site-name");
   await expect(sidebarName).toBeHidden();
   const catalogBounds = await catalog.boundingBox();
   const brandBounds = await sidebar.getByRole("button", { name: "Expandir menú de proyectos" }).boundingBox();
   assert.ok(catalogBounds.y >= brandBounds.y + brandBounds.height, "The desktop catalog starts below the menu button");
   const projectSubmenu = catalog.locator('.canvas-project-group[data-current="true"] .canvas-project-submenu');
   const overviewSubmenu = catalog.locator("[data-overview] .canvas-project-submenu");
   await expect(projectSubmenu).toBeHidden();
   await expect(overviewSubmenu).toBeHidden();

   const parent = catalog.getByRole("link", { name: "Iagro", exact: true });
   await parent.hover();
   await expect(sidebarName).toBeVisible();
   const expanded = await width();
   assert.ok(expanded > collapsed, "Hover expands the sidebar");
   await expect(projectSubmenu.getByRole("link")).toHaveCount(4);
   await expect(overviewSubmenu).toBeHidden();
   await expect(overviewSubmenu).toHaveAttribute("inert", "");
   await item.click();
   await expect(page).toHaveURL(/#business$/);
   await page.mouse.move(1400, 450);
   assert.equal(await width(), collapsed, "Leaving the sidebar after a click collapses it");
   await expect(sidebarName).toBeHidden();
   await expect(projectSubmenu).toBeHidden();
   await expect(overviewSubmenu).toBeHidden();

   await page.keyboard.press("Tab");
   await parent.focus();
   await page.keyboard.press("Tab");
   await expect(projectSubmenu.getByRole("link", { name: "Resumen" })).toBeFocused();
   assert.equal(await width(), expanded, "Keyboard focus keeps the sidebar expanded");
   await expect(projectSubmenu.getByRole("link")).toHaveCount(4);
   console.log("Portfolio sidebar: pointer exit and keyboard focus passed");

   const projectPage = page.getByRole("article", { name: "Iagro" });
   await expect(projectPage.locator("[data-portfolio-section]")).toHaveCount(4);
   await expect(item).toHaveAttribute("aria-current", "location");
   await page.mouse.move(1000, 450);
   await page.mouse.wheel(0, 12_000);
   await expect(projectSubmenu.locator("a", { hasText: "Demostración de uso" })).toHaveAttribute("aria-current", "location");
   await expect(page).toHaveURL(/#business$/);

   const checkDemo = async (projectId, sample = false) => {
      assert.equal(new URL(page.url()).searchParams.get("portfolio"), `${projectId}/simulation`);
      const logo = projectId === "red-de-agua" ? "riego-vivo" : projectId;
      const expectedIcon = sample ? "/brand/" + logo + ".svg" : "/favicon.png";
      await expect.poll(() => favicon.evaluate(link => new URL(link.href).pathname)).toBe(expectedIcon);
      await expect(sidebar).toBeVisible();
      await expect(page.locator(".canvas-site-header, .portfolio-section-nav")).toHaveCount(0);
      const back = sidebar.getByRole("link", { name: "Volver al portafolio" });
      await expect(back).toBeVisible();
      const search = sidebar.getByRole("button", { name: "Abrir búsqueda" });
      const backBounds = await back.boundingBox();
      const searchBounds = await search.boundingBox();
      assert.equal(backBounds.x, searchBounds.x, "Return and Search share a column");
      assert.ok(searchBounds.y >= backBounds.y + backBounds.height, "Search sits below Return");
      const label = search.locator(".canvas-project-label");
      await page.mouse.move(page.viewportSize().width - 20, 400);
      await expect(label).toHaveCSS("opacity", "0");
      const toggle = sidebar.getByRole("button", { name: "Expandir menú de proyectos" });
      if (await toggle.isVisible()) await toggle.click();
      else await search.hover();
      await expect(label).toHaveCSS("opacity", "1");
      await search.click();
      await expect(page.getByRole("searchbox", { name: "Buscar proyectos" })).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog", { name: "Buscar en el portafolio" })).toBeHidden();
      const collapse = sidebar.getByRole("button", { name: "Contraer menú de proyectos" });
      if (await collapse.isVisible()) await collapse.click();
      const workspace = await page.locator("[data-portfolio-demo] .canvas-page-content").boundingBox();
      assert.equal(workspace.y, 0, "The demonstration reaches the top of the viewport");
      const whatsapp = await page.getByRole("link", { name: "WhatsApp" }).boundingBox();
      const rail = await sidebar.boundingBox();
      assert.ok(whatsapp.x >= rail.x && whatsapp.x + whatsapp.width <= rail.x + rail.width, "WhatsApp stays in the left demonstration rail");
      if (sample) {
         await page.getByRole("button", { name: "Siguiente" }).click();
         await expect(page.getByRole("heading", { name: "Paso 2 de 3" })).toBeVisible();
      } else {
         await expect(page.locator(".environment-designer")).toBeVisible();
      }
      await back.click();
      await expect(favicon).toHaveAttribute("href", /\/brand\/portfolio\.svg$/);
      await expect(page.getByRole("heading", { name: "Portafolio" })).toBeVisible();
   };

   await sidebar.getByRole("link", { name: "Demostración de uso" }).click();
   await checkDemo("iagro");
   await expect(overviewSubmenu).toBeHidden();
   await catalog.getByRole("link", { name: "Portafolio", exact: true }).hover();
   await expect(overviewSubmenu.getByRole("link")).toHaveText(["Portada", "Experiencia", "Sobre mí", "Proyectos"], { useInnerText: true });
   await overviewSubmenu.getByRole("link", { name: "Experiencia" }).click();
   await expect(page).toHaveURL(/#experiencia$/);
   await expect(page.locator("#experiencia")).toBeFocused();
   await page.mouse.move(1400, 450);
   await expect(overviewSubmenu).toBeHidden();
   await page.setViewportSize({ width: 390, height: 844 });
   await page.goto(url.href);
   await summary.getByRole("link", { name: "Ver demostración" }).click();
   await checkDemo("iagro");
   const overviewURL = new URL(url);
   overviewURL.searchParams.set("portfolio", "overview");
   await page.goto(overviewURL.href);
   await expect(overviewSubmenu).toBeHidden();
   await sidebar.getByRole("button", { name: "Expandir menú de proyectos" }).click();
   await overviewSubmenu.getByRole("link", { name: "Sobre mí" }).click();
   await expect(page).toHaveURL(/#sobre-mi$/);
   await expect(page.getByRole("heading", { name: "Sobre mí" })).toBeInViewport();
   await expect(overviewSubmenu).toBeHidden();
   const sampleLinks = page.locator(".portfolio-gallery-grid a");
   await expect(sampleLinks.first()).toBeVisible();
   const samples = await sampleLinks.evaluateAll(links =>
      links.map(link => new URL(link.href).searchParams.get("portfolio")));
   assert.ok(samples.length > 0);
   for (const sample of samples) {
      const projectURL = new URL(url);
      projectURL.searchParams.set("portfolio", sample);
      await page.goto(projectURL.href);
      await expect(page.locator("[data-portfolio-section]")).toHaveCount(4);
      await expect(summary.locator(".portfolio-hero-summary")).not.toBeEmpty();
      await expect(page.getByRole("link", { name: "Ver demostración" })).toHaveCount(0);
      await page.locator(".portfolio-section-nav a").filter({ has: page.locator("svg.lucide-play") }).click();
      await checkDemo(sample, true);
   }

   const oldLink = new URL(url);
   oldLink.searchParams.set("portfolio", "architecture");
   await page.goto(oldLink.href);
   await expect(page.locator("#architecture-title")).toBeInViewport();
   await expect(page.getByRole("searchbox")).toBeHidden();
   await page.getByRole("button", { name: "Abrir búsqueda" }).click();
   const searchbox = page.getByRole("searchbox", { name: "Buscar proyectos" });
   const modal = page.getByRole("dialog", { name: "Buscar en el portafolio" });
   await expect(modal.getByRole("searchbox")).toBeFocused();
   await modal.getByRole("button", { name: "Filtros" }).click();
   await expect(modal.getByRole("group", { name: "Enfoque del proyecto" })).toBeVisible();
   await searchbox.fill("demostración de uso");
   await page.getByRole("search").getByRole("list", { name: "Subsecciones de Iagro" })
      .getByRole("link", { name: "Demostración de uso" }).click();
   await checkDemo("iagro");
   console.log(`Portfolio pages: scroll, legacy links and demo return verified for Iagro and ${samples.length} samples`);

   await page.setViewportSize({ width: 1450, height: 920 });
   await page.goto(overviewURL.href);
   const dock = page.getByRole("navigation", { name: "Recorrido del portafolio" });
   const previous = dock.locator('[data-direction="-1"]');
   const next = dock.locator('[data-direction="1"]');
   await expect(previous).toBeDisabled();
   await expect(next).toHaveText("Siguiente");
   await expect(dock.locator(".canvas-search-tag > span")).toHaveText(["Portafolio"]);
   await expect(dock.getByRole("button", { name: "Filtros" })).toBeHidden();
   await expect(page.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\//);
   const compactWidth = (await dock.boundingBox()).width;
   await dock.getByRole("searchbox").click();
   await dock.getByRole("button", { name: "Filtros" }).click();
   await expect(dock.getByRole("group", { name: "Enfoque del proyecto" })).toBeVisible();
   assert.ok((await dock.boundingBox()).width > compactWidth, "Desktop search expands the navigation overlay");
   await expect(modal).toBeHidden();
   await page.keyboard.press("Escape");
   await expect(dock).toHaveAttribute("data-search-open", "false");

   const route = [
      ...["portada", "experiencia", "sobre-mi", "proyectos"].map(chapter => ["overview", `#${chapter}`]),
      ...["iagro", ...samples].flatMap(project => ["", "#business", "#architecture", "#simulation"].map(hash => [project, hash])),
   ];
   const checkStop = async ([project, hash], control) => {
      const previousProject = new URL(page.url()).searchParams.get("portfolio");
      if (previousProject === project) await expect(control).toHaveText(control === previous ? "Volver" : "Siguiente");
      else await expect(control.locator(".portfolio-step-target > :is(svg, img)")).toHaveCount(1);
      await control.click();
      const current = new URL(page.url());
      assert.equal(current.searchParams.get("portfolio"), project);
      assert.equal(current.hash, hash);
      await expect(page.locator("[data-portfolio-editorial]")).toBeVisible();
      await expect(page.locator("[data-portfolio-demo]")).toHaveCount(0);
      await expect(dock.locator(".canvas-search-tag")).toHaveCount(1);
   };
   for (const stop of route.slice(1)) await checkStop(stop, next);
   await expect(next).toBeDisabled();
   for (const stop of route.slice(0, -1).reverse()) await checkStop(stop, previous);
   await expect(previous).toBeDisabled();
   console.log("Portfolio overlay: inline search, mobile modal, and all stops in both directions passed");
} finally {
   await browser.close();
}
