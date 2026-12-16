#!/usr/bin/env node
// Upscales images with the Adobe Firefly Precise Upsampler (POST /v3/images/upscale).
// It enlarges the original pixels without regenerating the render.
// Usage: node scripts/firefly-upscale.mjs <input...> [--out dir] [--factor 2|3|4|6] [--size 2048]
import fs from "node:fs";
import path from "node:path";

for (const f of [".env", ".env.local"]) {
  if (fs.existsSync(f)) process.loadEnvFile(f);
}

const API = "https://firefly-api.adobe.io";
const FACTORS = [2, 3, 4, 6];
const MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };

function parseArgs(argv) {
  const opts = { inputs: [], out: null, factor: null, size: 2048, seed: 1 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--out" || a === "-o") opts.out = argv[++i];
    else if (a === "--factor") opts.factor = Number(argv[++i]);
    else if (a === "--size" || a === "-s") opts.size = Number(argv[++i]);
    else if (a === "--seed") opts.seed = Number(argv[++i]);
    else if (a === "--help" || a === "-h") opts.help = true;
    else opts.inputs.push(a);
  }
  return opts;
}

function readDimensions(buf) {
  if (buf.subarray(1, 4).toString() === "PNG") return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let o = 2;
    while (o < buf.length) {
      const m = buf[o + 1];
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) {
        return { h: buf.readUInt16BE(o + 5), w: buf.readUInt16BE(o + 7) };
      }
      o += 2 + buf.readUInt16BE(o + 2);
    }
  }
  return null;
}

function headers(extra = {}) {
  return {
    Authorization: `Bearer ${process.env.FIREFLY_ACCESS_TOKEN}`,
    "x-api-key": process.env.FIREFLY_CLIENT_ID,
    ...extra,
  };
}

async function api(url, init) {
  const res = await fetch(url, init);
  const text = await res.text();
  if (!res.ok) throw new Error(`${res.status} ${init.method ?? "GET"} ${url}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}

function findUrl(node) {
  if (!node || typeof node !== "object") return null;
  if (typeof node.presignedUrl === "string") return node.presignedUrl;
  if (typeof node.url === "string") return node.url;
  for (const v of Object.values(node)) {
    const found = findUrl(v);
    if (found) return found;
  }
  return null;
}

async function processFile(file, opts) {
  const buf = fs.readFileSync(file);
  const ext = path.extname(file).toLowerCase();
  if (!MIME[ext]) throw new Error(`Unsupported extension: ${ext}`);
  const dims = readDimensions(buf);
  const factor =
    opts.factor ?? (dims ? FACTORS.find((f) => Math.max(dims.w, dims.h) * f >= opts.size) ?? 6 : 2);
  if (!FACTORS.includes(factor)) throw new Error("--factor must be 2, 3, 4 or 6");
  console.log(`-> ${file}${dims ? ` (${dims.w}x${dims.h})` : ""} x${factor}${dims ? ` -> ${dims.w * factor}x${dims.h * factor}` : ""}`);

  const upload = await api(`${API}/v2/storage/image`, {
    method: "POST",
    headers: headers({ "Content-Type": MIME[ext] }),
    body: buf,
  });
  const uploadId = upload.images?.[0]?.id;
  if (!uploadId) throw new Error("Upload did not return an id");

  const job = await api(`${API}/v3/images/upscale`, {
    method: "POST",
    headers: headers({ "Content-Type": "application/json", "x-model-version": "precise_upsampler_v1" }),
    body: JSON.stringify({ image: { source: { uploadId } }, seeds: [opts.seed], upscaleFactor: factor }),
  });
  const statusUrl = job.links?.result?.href;
  if (!statusUrl) throw new Error("No status link returned");

  let result;
  for (let i = 0; i < 120; i++) {
    await new Promise((r) => setTimeout(r, 3000));
    const st = await api(statusUrl, { method: "GET", headers: headers() });
    if (st.status === "succeeded") {
      result = st.result;
      break;
    }
    if (["failed", "cancelled", "timeout"].includes(st.status)) {
      throw new Error(`Job ${st.status}: ${JSON.stringify(st).slice(0, 300)}`);
    }
  }
  if (!result) throw new Error("Timed out waiting for the job");

  const url = findUrl(result);
  if (!url) throw new Error(`No output url in result: ${JSON.stringify(result).slice(0, 300)}`);
  const img = await fetch(url);
  if (!img.ok) throw new Error(`Download failed: ${img.status}`);

  const outDir = opts.out ?? path.dirname(file);
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, `${path.basename(file, ext)}-2k.png`);
  fs.writeFileSync(outFile, Buffer.from(await img.arrayBuffer()));
  console.log(`OK ${outFile}`);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help || opts.inputs.length === 0) {
    console.log(
      "Usage: node scripts/firefly-upscale.mjs <input...> [options]\n\n" +
        "  -o, --out <dir>    Output directory (default: next to the input)\n" +
        "      --factor <n>   Upscale factor 2, 3, 4 or 6 (default: smallest reaching --size)\n" +
        "  -s, --size <px>    Target long edge used to pick the factor (default: 2048)\n" +
        "      --seed <n>     Seed (default: 1)\n\n" +
        "Requires FIREFLY_CLIENT_ID + FIREFLY_CLIENT_SECRET, or FIREFLY_CLIENT_ID + FIREFLY_ACCESS_TOKEN (env, .env or .env.local).",
    );
    process.exit(opts.help ? 0 : 1);
  }
  if (!process.env.FIREFLY_ACCESS_TOKEN || !process.env.FIREFLY_CLIENT_ID) {
    console.error("Missing FIREFLY_ACCESS_TOKEN or FIREFLY_CLIENT_ID");
    process.exit(1);
  }
  let failed = 0;
  for (const file of opts.inputs) {
    try {
      await processFile(file, opts);
    } catch (e) {
      failed++;
      console.error(`FAIL ${file}: ${e.message}`);
    }
  }
  process.exit(failed ? 1 : 0);
}

main();
