//* @type Helper
//* @context Canvas
//* @utility Procedural low-poly faceted textures for the top and sides of each ground tile type, with several variants per type.

import { DefaultLoadingManager, CanvasTexture, LinearFilter, LinearMipmapLinearFilter, MirroredRepeatWrapping, NoColorSpace, RepeatWrapping, SRGBColorSpace } from "three";
import { dirtTileTextures, stoneTileTextures, grassTileTextures, strawTileTextures, strawTileNormalTextures } from "../../assets/manifest";
import type { TextureQuality } from "../../state/terrainTextureQuality";
import { CAP_HEIGHT, TILE_SIZE, type GroundTileType } from "./terrain.types";

const SIZE = 128;

type Draw = (context: CanvasRenderingContext2D, random: () => number) => void;

function seededRandom(seed: number) {
   let state = seed % 2147483647;
   if (state <= 0) state += 2147483646;
   return () => ((state = (state * 16807) % 2147483647) - 1) / 2147483646;
}

function parse(hex: string): [number, number, number] {
   const value = parseInt(hex.slice(1), 16);
   return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function paint(seed: number, draw: Draw, repeat = false) {
   const canvas = document.createElement("canvas");
   canvas.width = SIZE;
   canvas.height = SIZE;
   const context = canvas.getContext("2d");
   if (context) draw(context, seededRandom(seed));
   const texture = new CanvasTexture(canvas);
   texture.colorSpace = SRGBColorSpace;
   texture.magFilter = LinearFilter;
   texture.minFilter = LinearMipmapLinearFilter;
   texture.anisotropy = 4;
   if (repeat) texture.wrapS = texture.wrapT = RepeatWrapping;
   return texture;
}

/** Flat-shaded voronoi cells that imitate the faceted low-poly surface of the illustration. */
function facets(context: CanvasRenderingContext2D, random: () => number, base: string, cells: number, spread: number) {
   const color = parse(base);
   const seeds: { x: number; y: number; tone: number }[] = [];
   const grid = Math.ceil(Math.sqrt(cells));
   const step = SIZE / grid;
   for (let i = 0; i < grid; i++) {
      for (let j = 0; j < grid; j++) {
         seeds.push({ x: (i + random()) * step, y: (j + random()) * step, tone: 1 + (random() - 0.5) * spread * 2 });
      }
   }
   const image = context.createImageData(SIZE, SIZE);
   // Wrapped distance keeps the pattern seamless when the texture repeats.
   const distance = (a: number, b: number) => {
      const d = Math.abs(a - b);
      return d > SIZE / 2 ? SIZE - d : d;
   };
   for (let x = 0; x < SIZE; x++) {
      for (let y = 0; y < SIZE; y++) {
         let best = Infinity;
         let second = Infinity;
         let tone = 1;
         for (const seed of seeds) {
            const d = Math.hypot(distance(x, seed.x), distance(y, seed.y));
            if (d < best) {
               second = best;
               best = d;
               tone = seed.tone;
            } else if (d < second) second = d;
         }
         const factor = tone * (second - best < 1.6 ? 0.96 : 1);
         const offset = (y * SIZE + x) * 4;
         image.data[offset] = Math.min(255, color[0] * factor);
         image.data[offset + 1] = Math.min(255, color[1] * factor);
         image.data[offset + 2] = Math.min(255, color[2] * factor);
         image.data[offset + 3] = 255;
      }
   }
   context.putImageData(image, 0, 0);
}

function polygon(context: CanvasRenderingContext2D, cx: number, cy: number, radius: number, sides: number, rotation: number, fill: string) {
   context.beginPath();
   for (let i = 0; i < sides; i++) {
      const angle = rotation + (i / sides) * Math.PI * 2;
      const x = cx + Math.cos(angle) * radius;
      const y = cy + Math.sin(angle) * radius * 0.8;
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
   }
   context.closePath();
   context.fillStyle = fill;
   context.fill();
}

interface TopStyle {
   base: string;
   cells: number;
   spread: number;
}

const TOP_STYLES: Record<GroundTileType, TopStyle> = {
   grass: { base: "#a9d52c", cells: 16, spread: 0.05 },
   dirt: { base: "#f0a042", cells: 25, spread: 0.05 },
   stone: { base: "#efe0c6", cells: 12, spread: 0.035 },
   straw: { base: "#a77a3c", cells: 25, spread: 0.05 },
   soil: { base: "#a9682e", cells: 25, spread: 0.07 },
};

const VARIANT_SEEDS = [11, 37, 59, 83];

/** Number of look-alike variants per ground type, so large areas do not repeat visibly. */
export const TILE_VARIANTS = VARIANT_SEEDS.length;

const cache = new Map<string, CanvasTexture>();

function cached(key: string, create: () => CanvasTexture) {
   let texture = cache.get(key);
   if (!texture) {
      texture = create();
      cache.set(key, texture);
   }
   return texture;
}

export function getTopTexture(type: GroundTileType, variant: number) {
   return cached(`top-${type}-${variant}`, () => {
      const style = TOP_STYLES[type];
      return paint(VARIANT_SEEDS[variant % TILE_VARIANTS] + type.length, (context, random) => {
         facets(context, random, style.base, style.cells, style.spread);
         if (type === "grass") {
            // A few lighter and darker patches so the lawn does not look flat.
            for (let i = 0; i < 8; i++) {
               polygon(context, random() * SIZE, random() * SIZE, 5 + random() * 6, 5, random() * 3, random() < 0.5 ? "rgba(220,240,100,0.25)" : "rgba(110,160,30,0.15)");
            }
         }
      });
   });
}

/** Number of top and side variants offered for the textured grass tile. */
export const GRASS_TOP_VARIANTS = grassTileTextures.full.top.length;
export const GRASS_SIDE_VARIANTS = grassTileTextures.full.side.length;

/** Fixed-size canvas filled once the image is decoded, so the GPU texture is never resized after upload. */
function paintImage(url: string, width: number, height: number, source: (image: HTMLImageElement) => [number, number, number, number], mirrored = false, normalMap = false) {
   const canvas = document.createElement("canvas");
   canvas.width = width;
   canvas.height = height;
   const texture = new CanvasTexture(canvas);
   texture.colorSpace = normalMap ? NoColorSpace : SRGBColorSpace;
   if (normalMap) {
      // A flat normal keeps lighting stable until the authored map has decoded.
      const context = canvas.getContext("2d");
      if (context) {
         context.fillStyle = "rgb(128, 128, 255)";
         context.fillRect(0, 0, width, height);
      }
   }
   texture.magFilter = LinearFilter;
   texture.minFilter = LinearMipmapLinearFilter;
   texture.anisotropy = 8;
   texture.wrapS = texture.wrapT = mirrored ? MirroredRepeatWrapping : RepeatWrapping;
   const image = new Image();
   DefaultLoadingManager.itemStart(url);
   image.onload = () => {
      const [sx, sy, sw, sh] = source(image);
      canvas.getContext("2d")?.drawImage(image, sx, sy, sw, sh, 0, 0, width, height);
      texture.needsUpdate = true;
      DefaultLoadingManager.itemEnd(url);
   };
   image.onerror = () => {
      texture.userData.loadError = "No se pudo cargar una textura del terreno";
      DefaultLoadingManager.itemError(url); DefaultLoadingManager.itemEnd(url);
   };
   image.src = url;
   return texture;
}

/** Share of the side image that covers the cap wall, so the grass fringe keeps its real proportions. */
const SIDE_ASPECT = 750 / 2000;
const CAP_SIDE_SHARE = CAP_HEIGHT / (TILE_SIZE * SIDE_ASPECT);

/** Textured grass top, one image per tile. */
export function getGrassTopTexture(quality: TextureQuality, variant: number) {
   const index = variant % GRASS_TOP_VARIANTS;
   return cached(`grass-top-${quality}-${index}`, () => {
      const size = quality === "full" ? 768 : 512;
      return paintImage(grassTileTextures[quality].top[index], size, size, (image) => [0, 0, image.naturalWidth, image.naturalHeight]);
   });
}

/** Top slice of the side image (grass fringe plus a little dirt) matching the cap height. */
export function getGrassSideTexture(quality: TextureQuality, variant: number) {
   const index = variant % GRASS_SIDE_VARIANTS;
   return cached(`grass-side-${quality}-${index}`, () => {
      const width = quality === "full" ? 1024 : 512;
      return paintImage(grassTileTextures[quality].side[index], width, Math.round(width * CAP_HEIGHT / TILE_SIZE), (image) => [0, 0, image.naturalWidth, image.naturalHeight * CAP_SIDE_SHARE]);
   });
}

/** Whole side image: grass fringe on top, dirt below. Repeats along the edge and mirrors vertically for walls taller than one image. */
export function getGrassWallTexture(quality: TextureQuality, variant: number) {
   const index = variant % GRASS_SIDE_VARIANTS;
   return cached(`grass-wall-${quality}-${index}`, () => {
      const width = quality === "full" ? 1024 : 512;
      const texture = paintImage(grassTileTextures[quality].side[index], width, Math.round(width * SIDE_ASPECT), (image) => [0, 0, image.naturalWidth, image.naturalHeight]);
      texture.wrapT = MirroredRepeatWrapping;
      return texture;
   });
}

/** World height covered by one repetition of the side image over a tile-wide edge. */
export const GRASS_WALL_HEIGHT = TILE_SIZE * SIDE_ASPECT;

/** Fringe-free dirt crop of the side image, mirrored so tall columns tile seamlessly. */
export function getGrassColumnTexture(quality: TextureQuality) {
   return cached(`grass-column-${quality}`, () => {
      const size = quality === "full" ? 512 : 256;
      return paintImage(grassTileTextures[quality].side[0], size, size, (image) => {
         const sh = image.naturalHeight * 0.6;
         return [(image.naturalWidth - sh) / 2, image.naturalHeight * 0.4, sh, sh];
      }, true);
   });
}

/** Side wall of the top layer: grass fringe, orange dirt or cream stone. */
export function getCapSideTexture(type: GroundTileType) {
   return cached(`cap-${type}`, () =>
      paint(5, (context, random) => {
         if (type === "grass") {
            facets(context, random, "#8ebd27", 16, 0.07);
         } else if (type === "stone") {
            facets(context, random, "#d9c6a2", 12, 0.04);
         } else {
            facets(context, random, "#d9822f", 16, 0.06);
         }
      }),
   );
}

/** Brown dirt column with embedded tan pebbles; repeated once per tile of height by the terrain material. */
export function getColumnTexture() {
   return cached("column", () =>
      paint(
         23,
         (context, random) => {
            facets(context, random, "#a9592b", 16, 0.08);
            for (let i = 0; i < 3; i++) {
               const cx = 14 + random() * (SIZE - 28);
               const cy = 14 + random() * (SIZE - 28);
               const radius = 7 + random() * 5;
               polygon(context, cx + 2, cy + 3, radius, 6, random(), "rgba(70,30,10,0.35)");
               polygon(context, cx, cy, radius, 6, random(), "#dcab7c");
               polygon(context, cx - 2, cy - 2, radius * 0.5, 5, random(), "#efcba0");
            }
         },
         true,
      ),
   );
}



/** Grass borders in image order: left (-X), top (-Z), right (+X), bottom (+Z). */
export function stoneGrassMask(ix: number, iz: number, isGrass: (x: number, z: number) => boolean) {
   return [[-1, 0], [0, -1], [1, 0], [0, 1]].reduce((mask, [dx, dz], side) =>
      mask | (isGrass(ix + dx, iz + dz) ? 1 << side : 0), 0);
}

export const STONE_TEXTURE_VARIANTS = 32;
const stoneImages = new Map<string, Promise<HTMLImageElement>>();
function loadStoneImage(url: string) {
   if (!stoneImages.has(url)) stoneImages.set(url, new Promise((resolve, reject) => {
      const image = new Image(); image.onload = () => resolve(image);
      image.onerror = () => reject(new Error(`Terrain texture failed: ${url}`)); image.src = url;
   }));
   return stoneImages.get(url)!;
}

export function getDirtTopTexture(quality: TextureQuality, variant: number) {
   return cached(`dirt-top-${quality}-${variant % 2}`, () => {
      const size = quality === "full" ? 768 : 512;
      return paintImage(dirtTileTextures[quality].top[variant % 2], size, size, image => [0, 0, image.naturalWidth, image.naturalHeight]);
   });
}

export function getDirtWallTexture(quality: TextureQuality) {
   return cached(`dirt-wall-${quality}`, () => {
      const width = quality === "full" ? 768 : 512;
      return paintImage(dirtTileTextures[quality].side, width, Math.round(width * SIDE_ASPECT), image => [0, 0, image.naturalWidth, image.naturalHeight], true);
   });
}

/** Compose each quadrant from the supplied corner, straight edge or interior image.
 * This covers opposite borders, ends and isolated cells as well as single edges and corners. */
export function getStoneTopTexture(quality: TextureQuality, variant: number) {
   return cached(`stone-top-${quality}-${variant}`, () => {
      const size = quality === "full" ? 1024 : 512, mask = Math.floor(variant / 2);
      const canvas = document.createElement("canvas"); canvas.width = canvas.height = size;
      const texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace; texture.anisotropy = 8;
      const urls = stoneTileTextures[quality];
      const loadId = `terrain-stone:${quality}:${variant}`;
      DefaultLoadingManager.itemStart(loadId);
      Promise.all([urls.top[variant % 2], urls.edge, urls.corner].map(loadStoneImage)).then(([base, edge, corner]) => {
         const ctx = canvas.getContext("2d"); if (!ctx) return;
         const borders = [0, 1, 2, 3].filter(side => mask & (1 << side));
         const cornerTurn = [0, 1, 2, 3].find(side => mask === ((1 << side) | (1 << ((side + 1) % 4))));
         // Preserve the complete authored images for the common interior, edge and corner cases.
         if (borders.length <= 1 || cornerTurn !== undefined) {
            const source = cornerTurn !== undefined ? corner : borders.length ? edge : base;
            const turns = cornerTurn ?? borders[0] ?? 0;
            ctx.translate(size / 2, size / 2); ctx.rotate(turns * Math.PI / 2);
            ctx.drawImage(source, -size / 2, -size / 2, size, size);
            texture.needsUpdate = true; return;
         }
         // Adjacent sides meeting at each quadrant: NW, NE, SE, SW.
         for (let quadrant = 0; quadrant < 4; quadrant++) {
            const a = quadrant, b = (quadrant + 1) % 4;
            const first = !!(mask & (1 << a)), second = !!(mask & (1 << b));
            const source = first && second ? corner : first || second ? edge : base;
            const turns = first && second ? quadrant : first ? a : second ? b : 0;
            const x = quadrant === 1 || quadrant === 2 ? size / 2 : 0;
            const y = quadrant >= 2 ? size / 2 : 0;
            ctx.save(); ctx.beginPath(); ctx.rect(x, y, size / 2, size / 2); ctx.clip();
            ctx.translate(size / 2, size / 2); ctx.rotate(turns * Math.PI / 2);
            ctx.drawImage(source, -size / 2, -size / 2, size, size); ctx.restore();
         }
         texture.needsUpdate = true;
      }).catch(error => { texture.userData.loadError = "No se pudo cargar una textura del sendero"; DefaultLoadingManager.itemError(loadId); console.error(error); }).finally(() => DefaultLoadingManager.itemEnd(loadId));
      return texture;
   });
}

/** Shared bedding maps at the selected texture resolution. */
export function getStrawTopTexture(quality: TextureQuality, variant: number) {
   const index = variant % strawTileTextures[quality].length;
   return cached(`straw-top-${quality}-${index}`, () => {
      const size = quality === "full" ? 768 : 512;
      return paintImage(strawTileTextures[quality][index], size, size, image => [0, 0, image.naturalWidth, image.naturalHeight]);
   });
}

/** Shared linear normal maps matching the bedding color maps in resolution and UVs. */
export function getStrawTopNormalTexture(quality: TextureQuality, variant: number) {
   const index = variant % strawTileNormalTextures[quality].length;
   return cached(`straw-normal-${quality}-${index}`, () => {
      const size = quality === "full" ? 768 : 512;
      return paintImage(strawTileNormalTextures[quality][index], size, size,
         image => [0, 0, image.naturalWidth, image.naturalHeight], false, true);
   });
}
