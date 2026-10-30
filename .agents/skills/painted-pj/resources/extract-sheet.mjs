/** Slice a generated, uniformly registered sprite sheet without altering its cells. */
import path from "node:path";
import { createRequire } from "node:module";
import { readFile, writeFile, mkdir, access } from "node:fs/promises";
import { parseArgs } from "node:util";

const { values } = parseArgs({ options: {
  input: { type: "string" }, output: { type: "string" },
  columns: { type: "string" }, rows: { type: "string" }, names: { type: "string" },
  size: { type: "string" },
  "row-offsets": { type: "string" },
  "modules-from": { type: "string", default: "canvas/package.json" },
} });
const columns = Number(values.columns), rows = Number(values.rows);
const names = values.names?.split(",") ?? [];
const requestedSize = values.size === undefined ? null : Number(values.size);
const rowOffsets = values["row-offsets"]?.split(",").map(Number) ?? Array(rows).fill(0);
if (!values.input || !values.output || !Number.isInteger(columns) || !Number.isInteger(rows)
  || columns < 1 || rows < 1 || columns * rows > 100 || names.length !== columns * rows
  || new Set(names).size !== names.length || names.some(name => !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name))
  || rowOffsets.length !== rows || rowOffsets.some(offset => !Number.isInteger(offset))
  || requestedSize !== null && (!Number.isInteger(requestedSize) || requestedSize < 1 || requestedSize > 4096)) {
  throw new Error("Provide --input, --output, positive --columns/--rows and unique row-major --names in lowercase kebab case.");
}
await mkdir(values.output, { recursive: true });
const destinations = names.map(name => path.resolve(values.output, `${name}.png`));
for (const destination of destinations) {
  try { await access(destination); } catch (error) { if (error.code === "ENOENT") continue; throw error; }
  throw new Error(`Keep prior frames: output already exists at ${destination}`);
}
const require = createRequire(path.resolve(values["modules-from"]));
const { chromium } = require("playwright");
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  await page.route("**/*", route => route.abort());
  const result = await page.evaluate(async ({ base64, columns, rows, requestedSize, rowOffsets }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const sourceSize = image.naturalWidth / columns;
    const size = requestedSize ?? sourceSize;
    if (!Number.isInteger(size) || image.naturalHeight / rows !== sourceSize) {
      throw new Error(`Sheet ${image.naturalWidth}x${image.naturalHeight} must divide into square cells on the ${columns}x${rows} grid.`);
    }
    // Normalize the whole sheet once; never independently fit a character's bounds.
    const sheet = document.createElement("canvas");
    sheet.width = size * columns;
    sheet.height = size * rows;
    const sheetContext = sheet.getContext("2d");
    sheetContext.imageSmoothingEnabled = true;
    sheetContext.imageSmoothingQuality = "high";
    sheetContext.drawImage(image, 0, 0, sheet.width, sheet.height);
    const cells = [], bounds = [];
    for (let index = 0; index < columns * rows; index++) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(sheet, index % columns * size, Math.floor(index / columns) * size, size, size, 0, rowOffsets[Math.floor(index / columns)], size, size);
      const pixels = ctx.getImageData(0, 0, size, size).data;
      let left = size, top = size, right = -1, bottom = -1;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        if (pixels[(y * size + x) * 4 + 3] > 16) {
          left = Math.min(left, x); right = Math.max(right, x);
          top = Math.min(top, y); bottom = Math.max(bottom, y);
        }
      }
      bounds.push({ left, top, right, bottom, touchesEdge: left === 0 || top === 0 || right === size - 1 || bottom === size - 1 });
      cells.push(canvas.toDataURL("image/png").split(",")[1]);
    }
    return { width: image.naturalWidth, height: image.naturalHeight, size, cells, bounds };
  }, { base64: (await readFile(values.input)).toString("base64"), columns, rows, requestedSize, rowOffsets });
  for (let index = 0; index < names.length; index++) await writeFile(destinations[index], Buffer.from(result.cells[index], "base64"));
  const manifest = { source: values.input, width: result.width, height: result.height, cellSize: result.size, columns, rows, rowOffsets,
    frames: names.map((name, index) => ({ name, ...result.bounds[index] })) };
  await writeFile(path.join(values.output, `${names[0]}-sheet.json`), JSON.stringify(manifest, null, 2) + "\n");
  console.log(JSON.stringify(manifest, null, 2));
} finally { await browser.close(); }
