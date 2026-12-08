import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";

const url = new URL("/", process.argv[2] ?? "http://127.0.0.1:8081");
url.search = "renderMode=off&canvasSection=designer";
const browser = await chromium.launch();
try {
   const page = await browser.newPage({ viewport: { width: 1450, height: 920 }, reducedMotion: "reduce", serviceWorkers: "block" });
   await page.addInitScript(() => localStorage.setItem("poultry-track:automatic-guide", "off"));
   await page.goto(url.href);
   const sidebar = page.getByRole("navigation", { name: "Proyectos del portafolio" });
   const item = sidebar.getByRole("link", { name: "Propuesta de negocio" });
   const width = () => sidebar.evaluate(element => element.getBoundingClientRect().width);
   const collapsed = await width();

   await item.hover();
   const expanded = await width();
   assert.ok(expanded > collapsed, "Hover expands the sidebar");
   await item.click();
   await expect(item).toHaveAttribute("aria-current", "page");
   await page.mouse.move(1400, 450);
   assert.equal(await width(), collapsed, "Leaving the sidebar after a click collapses it");

   await page.keyboard.press("Tab");
   await expect(sidebar.getByRole("link", { name: "Arquitectura del sistema" })).toBeFocused();
   assert.equal(await width(), expanded, "Keyboard focus keeps the sidebar expanded");
   console.log("Portfolio sidebar: pointer exit and keyboard focus passed");
} finally {
   await browser.close();
}
