/** A pixel crop is metadata; every cell still shares one physical PNG. */
export function portraitSheet(src: string) {
  const [url, fragment = ""] = src.split("#");
  const match = /^xywh=(\d+),(\d+),(\d+),(\d+)$/.exec(fragment);
  return { url, crop: match ? match.slice(1).map(Number) : undefined };
}

export function resolvePortraitAsset(file: string, resolve: (path: string) => string) {
  const [path, fragment] = file.split("#");
  const url = resolve(path);
  return url ? url + (fragment ? `#${fragment}` : "") : "";
}

export async function decodePortrait(src: string) {
  const image = new Image();
  image.src = portraitSheet(src).url;
  await image.decode();
}
