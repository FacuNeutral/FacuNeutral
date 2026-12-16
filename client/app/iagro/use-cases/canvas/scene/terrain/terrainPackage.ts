import { BufferAttribute, BufferGeometry } from "three";
import type { Scenario } from "../../data/scenarioSchema";
import { sceneBounds } from "./sceneBounds";
import type { buildTerrain } from "./buildTerrain";
import type { VegetationPlacement } from "./vegetationPlacements";

export interface TerrainPackage {
   terrain: ReturnType<typeof buildTerrain>;
   plants: VegetationPlacement[];
}

/** Hash authored inputs. Generated heights can differ by a few ULPs across JavaScript engines. */
export function terrainPackageKey(scene: Scenario, rendered: Pick<Scenario, "tiles" | "bounds">) {
   const { id, tiles, ground, relief, seed, terrainStyle, undulation, terrainCells, stones, gap } = scene;
   const enclosures = scene.objects.filter(object => object.object === "enclosure")
      .map(({ id, variant, position, rotation, size }) => [id, variant, position, rotation, size]);
   const input = JSON.stringify([
      id, tiles, ground, relief, seed, terrainStyle, undulation, terrainCells, stones, gap,
      sceneBounds(scene), sceneBounds(rendered), enclosures,
   ], (_key, value: unknown) => value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0))
      : value);
   let a = 0x811c9dc5, b = 0x9e3779b9;
   for (let i = 0; i < input.length; i++) {
      const code = input.charCodeAt(i);
      a = Math.imul(a ^ code, 0x01000193);
      b = Math.imul(b ^ code, 0x85ebca6b);
   }
   return [a, b].map(n => (n >>> 0).toString(16).padStart(8, "0")).join("");
}

type Attribute = { name: string; size: number; length: number };
type Header = {
   surfaces: Attribute[][];
   lines: Attribute[];
   blocks: TerrainPackage["terrain"]["blocks"];
   rocks: TerrainPackage["terrain"]["rocks"];
   plants: TerrainPackage["plants"];
};

/** JSON metadata followed by aligned, contiguous Float32 attributes. */
export function encodeTerrainPackage({ terrain, plants }: TerrainPackage) {
   const arrays: Float32Array[] = [];
   const attributes = (g: BufferGeometry) => Object.entries(g.attributes).map(([name, attribute]) => {
      const values = attribute.array as Float32Array;
      arrays.push(values);
      return { name, size: attribute.itemSize, length: values.length };
   });
   const header: Header = { surfaces: terrain.surfaces.map(attributes), lines: attributes(terrain.lines), blocks: terrain.blocks, rocks: terrain.rocks, plants };
   const metadata = new TextEncoder().encode(JSON.stringify(header));
   const dataStart = 4 + Math.ceil(metadata.length / 4) * 4;
   const bytes = new Uint8Array(dataStart + arrays.reduce((size, array) => size + array.byteLength, 0));
   new DataView(bytes.buffer).setUint32(0, metadata.length, true);
   bytes.set(metadata, 4);
   let offset = dataStart;
   for (const array of arrays) {
      bytes.set(new Uint8Array(array.buffer, array.byteOffset, array.byteLength), offset);
      offset += array.byteLength;
   }
   return bytes;
}

export function decodeTerrainPackage(bytes: ArrayBuffer): TerrainPackage {
   const length = new DataView(bytes).getUint32(0, true);
   const header: Header = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, length)));
   let offset = 4 + Math.ceil(length / 4) * 4;
   const geometry = (attributes: Attribute[]) => {
      const result = new BufferGeometry();
      for (const { name, size, length } of attributes) {
         result.setAttribute(name, new BufferAttribute(new Float32Array(bytes, offset, length), size));
         offset += length * 4;
      }
      return result;
   };
   const surfaces = header.surfaces.map(geometry), lines = geometry(header.lines);
   if (offset !== bytes.byteLength) throw new Error("Unexpected terrain package size");
   return { terrain: { surfaces, lines, blocks: header.blocks, rocks: header.rocks }, plants: header.plants };
}
