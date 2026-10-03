//* @type Helper
//* @context Canvas
//* @utility Procedural low-poly faceted textures for the top and sides of each ground tile type, with several variants per type.

import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from "three";
import type { GroundTileType } from "./terrain.types";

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
   soil: { base: "#9a5230", cells: 25, spread: 0.07 },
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


