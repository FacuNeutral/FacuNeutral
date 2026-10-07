//* @type Helper
//* @context Canvas
//* @utility Shared geometries of the ground tiles: beveled top caps (with furrows on soil), loose pebbles and seeds, and the dirt column.

import { BoxGeometry, Color, Euler, Float32BufferAttribute, IcosahedronGeometry, Matrix4, Quaternion, Vector3, type BufferGeometry } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CAP_HEIGHT, TILE_SIZE, type GroundTileType } from "./terrain.types";

const BEVEL = 0.03;
const HALF_CAP = CAP_HEIGHT / 2;

function seededRandom(seed: number) {
   let state = seed % 2147483647;
   if (state <= 0) state += 2147483646;
   return () => ((state = (state * 16807) % 2147483647) - 1) / 2147483646;
}

function box(width: number, height: number, depth: number, x: number, y: number, z: number, radius = BEVEL) {
   return new RoundedBoxGeometry(width, height, depth, 3, radius).translate(x, y, z);
}

/** Low-poly rock: a squashed icosahedron with its own flat vertex color. */
function rock(radius: number, x: number, y: number, z: number, random: () => number, color: string) {
   const geometry = new IcosahedronGeometry(radius, 0);
   const matrix = new Matrix4().compose(
      new Vector3(x, y, z),
      new Quaternion().setFromEuler(new Euler(random() * 0.6, random() * Math.PI * 2, random() * 0.6)),
      new Vector3(1 + random() * 0.4, 0.6 + random() * 0.3, 1 + random() * 0.4),
   );
   geometry.applyMatrix4(matrix);
   const tint = new Color(color).multiplyScalar(0.9 + random() * 0.2);
   const colors: number[] = [];
   for (let i = 0; i < geometry.attributes.position.count; i++) colors.push(tint.r, tint.g, tint.b);
   geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
   return geometry;
}

const cache = new Map<string, BufferGeometry | null>();

function cached(key: string, create: () => BufferGeometry | null) {
   if (!cache.has(key)) cache.set(key, create());
   return cache.get(key) ?? null;
}

/** Deterministic 0..1 noise from a position, so duplicated box vertices get the same offset and faces stay closed. */
function hash(x: number, y: number, z: number, salt: number) {
   const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + salt * 53.3) * 43758.5453;
   return n - Math.floor(n);
}

/** Shared deterministic chips for cube caps and sculpted terrain cell edges. */
export function terrainRimInset(x: number, y: number, z: number, type: GroundTileType, gap: number) {
   return hash(x, y, z, type.length) * gap;
}

/** Box whose rim is chipped and uneven like fractured stone; its lower edge stays flush with the dirt column. */
function chippedCap(type: GroundTileType, gap: number) {
   const half = TILE_SIZE / 2;
   const box = new BoxGeometry(TILE_SIZE, CAP_HEIGHT, TILE_SIZE, 6, 2, 6);
   const position = box.attributes.position;
   for (let i = 0; i < position.count; i++) {
      const x = position.getX(i);
      let y = position.getY(i);
      const z = position.getZ(i);
      const onRim = Math.abs(x) > half - 1e-4 || Math.abs(z) > half - 1e-4;
      const salt = type.length;
      let nx = x;
      let nz = z;
      if (onRim) {
         // Chips never reach further in than `gap`, so neighbouring tiles leave at most that space between them.
         const inward = terrainRimInset(x, y, z, type, gap);
         nx = x - Math.sign(x) * (Math.abs(x) > half - 1e-4 ? inward : 0);
         nz = z - Math.sign(z) * (Math.abs(z) > half - 1e-4 ? inward : 0);
         if (y > HALF_CAP - 1e-4) y -= hash(x, y, z, salt + 1) * 0.05;
         else if (y >= -HALF_CAP + 1e-4) y += (hash(x, y, z, salt + 3) - 0.5) * 0.08;
      } else if (y > HALF_CAP - 1e-4) y += (hash(x, y, z, salt + 4) - 0.5) * 0.02;
      position.setXYZ(i, nx, y, nz);
   }
   const flat = box.toNonIndexed();
   box.dispose();
   flat.computeVertexNormals();
   return flat;
}

/** Top layer, centered on the origin and CAP_HEIGHT tall. Soil gets an outer rim and three furrow ridges. */
export function getCapGeometry(type: GroundTileType, gap = 0) {
   return cached(`cap-${type}-${gap.toFixed(3)}`, () => {
      if (type !== "soil") return chippedCap(type, gap);

      const ridge = 0.16;
      const baseHeight = CAP_HEIGHT - ridge + 0.04;
      const top = HALF_CAP - ridge / 2;
      const parts: BufferGeometry[] = [box(TILE_SIZE, baseHeight, TILE_SIZE, 0, -HALF_CAP + baseHeight / 2, 0, 0.05)];
      const edge = TILE_SIZE / 2 - 0.05;
      parts.push(box(TILE_SIZE, ridge, 0.1, 0, top, edge, 0.04), box(TILE_SIZE, ridge, 0.1, 0, top, -edge, 0.04));
      parts.push(box(0.1, ridge, TILE_SIZE - 0.1, edge, top, 0, 0.04), box(0.1, ridge, TILE_SIZE - 0.1, -edge, top, 0, 0.04));
      for (const z of [-0.44, 0, 0.44]) parts.push(box(1.3, ridge, 0.32, 0, top, z, 0.06));
      const merged = mergeGeometries(parts);
      parts.forEach((part) => part.dispose());
      return merged;
   });
}

/** Loose rocks on dirt and seeds on soil, different for each variant. Null when the type has none. */
export function getPropsGeometry(type: GroundTileType, variant: number) {
   return cached(`props-${type}-${variant}`, () => {
      const random = seededRandom(101 + variant * 17);
      const parts: BufferGeometry[] = [];
      if (type === "dirt" || type === "grass") {
         const count = 3 + Math.floor(random() * 3);
         for (let i = 0; i < count; i++) {
            const radius = 0.035 + random() * 0.05;
            parts.push(rock(radius, (random() - 0.5) * 1.2, HALF_CAP + radius * 0.2, (random() - 0.5) * 1.2, random, random() < 0.5 ? "#cfc8bd" : "#b7afa4"));
         }
      } else if (type === "soil") {
         const top = HALF_CAP + 0.01;
         for (const z of [-0.44, 0, 0.44]) {
            for (let x = -0.5; x <= 0.5; x += 0.25) {
               if (random() < 0.3) continue;
               parts.push(rock(0.032 + random() * 0.01, x + (random() - 0.5) * 0.08, top, z + (random() - 0.5) * 0.14, random, "#e3c59a"));
            }
         }
      }
      if (!parts.length) return null;
      const merged = mergeGeometries(parts);
      parts.forEach((part) => part.dispose());
      return merged;
   });
}

export function getColumnGeometry() {
   return cached("column", () => new BoxGeometry(1, 1, 1)) as BufferGeometry;
}

