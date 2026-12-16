import type { PortraitCharacter } from "../data/portraitAnimations";
import { portraitSheet } from "@/iagro/use-cases/components/portraitSheet";

async function originalPixels(src: string) {
  if (!src) throw new Error("Missing original asset");
  const { url, crop } = portraitSheet(src);
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error("Original could not be loaded");
  const bytes = await response.arrayBuffer();
  // Changing a crop invalidates its review even when sheet bytes stay identical.
  const cropBytes = crop ? new TextEncoder().encode(`#xywh=${crop.join(",")}`) : new Uint8Array();
  const hashBytes = new Uint8Array(bytes.byteLength + cropBytes.length);
  hashBytes.set(new Uint8Array(bytes)); hashBytes.set(cropBytes, bytes.byteLength);
  const sha256 = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", hashBytes)), b => b.toString(16).padStart(2, "0")).join("");
  // Hash and inspect the same bytes, even when an existing URL was overwritten.
  const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
  const canvas = document.createElement("canvas"); canvas.width = crop?.[2] ?? image.width; canvas.height = crop?.[3] ?? image.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  if (crop) {
    const [x, y, w, h] = crop;
    if (x + w > image.width || y + h > image.height) { image.close(); throw new Error("Sprite cell exceeds sheet bounds"); }
    ctx.drawImage(image, x, y, w, h, 0, 0, w, h);
  } else ctx.drawImage(image, 0, 0);
  image.close();
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  let mass = 0, x = 0, y = 0, minAlpha = 255, maxAlpha = 0;
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3]; mass += a; x += ((i / 4) % canvas.width) * a; y += Math.floor(i / 4 / canvas.width) * a;
    minAlpha = Math.min(minAlpha, a); maxAlpha = Math.max(maxAlpha, a);
  }
  return { data, width: canvas.width, height: canvas.height, sha256, centroid: [x / mass, y / mass], alphaRange: [minAlpha, maxAlpha] };
}
type Pixels = Awaited<ReturnType<typeof originalPixels>>;
function difference(a: Pixels, b: Pixels) {
  if (a.width !== b.width || a.height !== b.height) return null;
  let sum = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    const aa = a.data[i + 3] / 255, ba = b.data[i + 3] / 255;
    for (let c = 0; c < 3; c++) sum += Math.abs(a.data[i + c] * aa - b.data[i + c] * ba);
    sum += Math.abs(a.data[i + 3] - b.data[i + 3]);
  }
  return Number((sum / a.data.length / 255).toFixed(6));
}

/** Always decode original bytes at natural resolution, regardless of preview mode. */
export async function checkPortraitOriginals(character: PortraitCharacter, resolve: (file: string) => string, candidate?: string) {
  const sources = [...character.frames.map(f => ({ id: f.id, original: f.original })), ...(candidate && !character.frames.some(f => f.original === candidate) ? [{ id: "candidate", original: candidate }] : [])];
  const pixels = new Map<string, Pixels>();
  const failures: { frameId: string; error: string }[] = [];
  for (const source of sources) {
    try {
      if (!source.original.includes("/originals/")) throw new Error("Testing requires a file in originals/");
      pixels.set(source.id, await originalPixels(resolve(source.original)));
    } catch (e) { failures.push({ frameId: source.id, error: String(e instanceof Error ? e.message : e) }); }
  }
  const base = pixels.get(character.base);
  if (!base) throw new Error("Original base could not be decoded");
  const frames = sources.filter(s => pixels.has(s.id)).map(source => {
    const p = pixels.get(source.id)!;
    const delta = difference(base, p);
    const shift = Number(Math.hypot(p.centroid[0] - base.centroid[0], p.centroid[1] - base.centroid[1]).toFixed(3));
    return { frameId: source.id, original: source.original, width: p.width, height: p.height, sha256: p.sha256, alphaRange: p.alphaRange, baseDelta: delta, centroidShiftPx: shift,
      errors: [...(delta === null ? ["Dimensions differ from original base"] : []), ...(p.alphaRange[0] !== 0 || p.alphaRange[1] < 250 ? ["Missing transparent background or opaque character"] : [])],
      warnings: [...(shift > 3 ? ["Silhouette centroid moved more than 3 source pixels; inspect registration"] : []), ...(delta !== null && delta > .025 ? ["Broad visual change; inspect stationary features"] : [])],
    };
  });
  const transitions = character.clips.flatMap(clip => {
    const ids = clip.pauseMs > 0 ? [character.base, ...clip.frames.map(f => f.frameId), character.base] : [...clip.frames.map(f => f.frameId), clip.frames[0].frameId];
    return ids.slice(1).map((id, index) => ({ clipId: clip.id, from: ids[index], to: id, delta: pixels.has(ids[index]) && pixels.has(id) ? difference(pixels.get(ids[index])!, pixels.get(id)!) : null }));
  });
  return { characterId: character.id, resolution: "original" as const, testedAt: new Date().toISOString(), sourceSize: [base.width, base.height], frames, failures, transitions, technicalPass: failures.length === 0 && frames.every(f => f.errors.length === 0), visualReviewRequired: true, settings: character };
}
export type PortraitReport = Awaited<ReturnType<typeof checkPortraitOriginals>>;
