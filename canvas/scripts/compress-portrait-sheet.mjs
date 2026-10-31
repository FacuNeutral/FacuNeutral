// Same Chromium Canvas 2D pipeline as painted-pj/resources/compress-images.mjs,
// extended to preserve a rectangular sprite sheet instead of standalone frames.
import { chromium } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";

const [source, destination] = process.argv.slice(2);
if (!source || !destination || source === destination) throw new Error("Provide distinct original and runtime PNG paths");
const input = await readFile(source);
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  const png = await page.evaluate(async base64 => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    if (image.naturalWidth !== 2508 || image.naturalHeight !== 1254) throw new Error("Expected eight 627px square cells");
    const canvas = document.createElement("canvas");
    canvas.width = 1200; canvas.height = 600;
    const context = canvas.getContext("2d");
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, 1200, 600);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  }, input.toString("base64"));
  await writeFile(destination, Buffer.from(png));
  console.log(JSON.stringify({ originalBytes: input.length, runtimeBytes: png.length, cells: 8, originalCell: 627, runtimeCell: 300 }));
} finally { await browser.close(); }
