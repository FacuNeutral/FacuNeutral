import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BufferGeometry, Color, Float32BufferAttribute, InstancedMesh, MeshStandardMaterial, Object3D, type Texture } from "three";
import type { TerrainProps } from "./Terrain";
import { CAP_HEIGHT, DEFAULT_TILE_GAP, MAX_TILE_GAP, TILE_DEPTH, TILE_SIZE } from "./terrain.types";
import { cellSurfaceHeight } from "./terrainSurface";
import RiverPlants from "./RiverPlants";
import TerrainVegetation from "./TerrainVegetation";
import AquaticWildlife from "../../objects/environmental/aquatic-wildlife/AquaticWildlife";
import { aquaticPlacements } from "./aquaticPlacements";
import { CLIFF_ROCK_GEOMETRIES } from "./cliffRockGeometry";
import { getStrawTopTexture, getDirtTopTexture, getDirtWallTexture, getStoneTopTexture, stoneGrassMask, STONE_TEXTURE_VARIANTS, getGrassTopTexture, getGrassWallTexture, GRASS_SIDE_VARIANTS, GRASS_TOP_VARIANTS, GRASS_WALL_HEIGHT, TILE_VARIANTS } from "./groundTextures";
import { useTerrainTextureQuality } from "../../state/terrainTextureQuality";
import { tuneTerrainMaterial } from "../../state/terrainTextureTuning";
import { getPropsGeometry, terrainRimInset } from "./groundGeometry";
import { terrainGrassVariant, terrainStrawVariant, terrainVariant, terrainSideVariant, terrainStoneRank } from "./terrainVariation";

type Point = [number, number, number, number]; // x, y, z, path coverage
type Bucket = { positions: number[]; colors: number[]; uv: number[] };
type Block = { x: number; y: number; z: number; sx: number; sy: number; sz: number; shade: number };
/** Cached grass textures shared by every terrain instance. */
const sharedMaps = new Set<Texture>();
const wallMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });
const LOOSE_STONES_BUCKET = 7 + TILE_VARIANTS - 1;
/** Textured grass walls, one bucket per side variant, placed after the loose stones. */
const GRASS_WALL_BUCKET = LOOSE_STONES_BUCKET + 1;
const DIRT_TOP_BUCKET = GRASS_WALL_BUCKET + GRASS_SIDE_VARIANTS;
const STONE_TOP_BUCKET = DIRT_TOP_BUCKET + 2;
const DIRT_WALL_BUCKET = STONE_TOP_BUCKET + STONE_TEXTURE_VARIANTS;
const STRAW_TOP_BUCKET = DIRT_WALL_BUCKET + 1;

/** Clip triangles into actual shoreline/path polygons rather than layering square decals. */
function clip(points: Point[], value: (p: Point) => number, threshold: number, above: boolean) {
   const result: Point[] = [];
   for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length], va = value(a), vb = value(b);
      const insideA = above ? va >= threshold : va <= threshold, insideB = above ? vb >= threshold : vb <= threshold;
      if (insideA) result.push(a);
      if (insideA !== insideB) {
         const t = (threshold - va) / (vb - va);
         result.push(a.map((n, axis) => n + (b[axis] - n) * t) as Point);
      }
   }
   return result;
}
function emit(bucket: Bucket, polygon: Point[], color: string, variation: number, level?: number) {
   const shade = new Color(color).multiplyScalar(variation);
   for (let i = 1; i < polygon.length - 1; i++) for (const p of [polygon[0], polygon[i], polygon[i + 1]]) {
      bucket.positions.push(p[0], level ?? p[1], p[2]); bucket.colors.push(shade.r, shade.g, shade.b);
      // World coordinates, mirrored repetition: continuous across cells without assuming source PNGs are seamless.
      bucket.uv.push(p[0] / TILE_SIZE + 0.5, p[2] / TILE_SIZE + 0.5);
   }
}
/** Wall quad [top a, top b, bottom b, bottom a]; u follows the edge segment, v hangs from the top of each column. */
function emitWall(bucket: Bucket, quad: Point[], u0: number, u1: number) {
   // Canvas textures are flipped, so v = 1 is the image top (grass fringe) and v decreases downwards.
   const u = [u0, u1, u1, u0], v = [1, 1, 1 - (quad[1][1] - quad[2][1]) / GRASS_WALL_HEIGHT, 1 - (quad[0][1] - quad[3][1]) / GRASS_WALL_HEIGHT];
   for (const i of [0, 1, 2, 0, 2, 3]) {
      bucket.positions.push(quad[i][0], quad[i][1], quad[i][2]); bucket.colors.push(1, 1, 1); bucket.uv.push(u[i], v[i]);
   }
}
function geometry(bucket: Bucket) {
   const g = new BufferGeometry();
   g.setAttribute("position", new Float32BufferAttribute(bucket.positions, 3));
   g.setAttribute("color", new Float32BufferAttribute(bucket.colors, 3));
   g.setAttribute("uv", new Float32BufferAttribute(bucket.uv, 2));
   g.computeVertexNormals(); return g;
}
export function buildTerrain({ tiles, cellAt, heightAt, tileType, includeCell, stones = 1, gap: gapProp = DEFAULT_TILE_GAP }: TerrainProps) {
   const gap = Math.max(0, Math.min(MAX_TILE_GAP, gapProp));
   const buckets = Array.from({ length: STRAW_TOP_BUCKET + 2 }, (): Bucket => ({ positions: [], colors: [], uv: [] }));
   const blocks: Block[] = [], rocks: Block[] = [], grid: number[] = [];
   const start = -Math.floor(tiles / 2);
   const present = (x: number, z: number) => x >= start && z >= start && x < start + tiles && z < start + tiles && cellAt?.(x, z)?.present !== false;
   const isGrass = (x: number, z: number) => present(x, z) && (!includeCell || includeCell(x, z)) && tileType(x, z) === "grass";
   const sample = (ix: number, iz: number, u: number, v: number, chip = true): Point => {
      const cell = cellAt?.(ix, iz);
      const index = Math.round(v * 4) * 5 + Math.round(u * 4);
      let x = (u - 0.5) * TILE_SIZE, z = (v - 0.5) * TILE_SIZE;
      if (chip && (u === 0 || u === 1 || v === 0 || v === 1)) {
         const inset = terrainRimInset(x, CAP_HEIGHT / 2, z, tileType(ix, iz), gap);
         if (u === 0 || u === 1) x -= Math.sign(x) * inset;
         if (v === 0 || v === 1) z -= Math.sign(z) * inset;
      }
      return [ix * TILE_SIZE + x, cellSurfaceHeight(cell, u, v, heightAt?.(ix, iz) ?? 0), iz * TILE_SIZE + z, cell?.path?.[index] ?? 0];
   };
   for (let iz = start; iz < start + tiles; iz++) for (let ix = start; ix < start + tiles; ix++) {
      if (!present(ix, iz) || (includeCell && !includeCell(ix, iz))) continue;
      const cell = cellAt?.(ix, iz), level = cell?.waterLevel;
      const type = tileType(ix, iz);
      const variant = terrainVariant(ix, iz), wallBucket = buckets[GRASS_WALL_BUCKET + terrainSideVariant(ix, iz)];
      const grassVariant = (cell?.textureVariant ?? terrainGrassVariant(ix, iz)) % GRASS_TOP_VARIANTS, grassBucket = grassVariant === 0 ? 0 : 6 + grassVariant;
      const stoneVariant = (cell?.textureVariant ?? (stoneGrassMask(ix, iz, isGrass) * 2 + variant % 2)) % STONE_TEXTURE_VARIANTS;
      const dirtVariant = (cell?.textureVariant ?? variant) % 2;
      const strawVariant = (cell?.textureVariant ?? terrainStrawVariant(ix, iz)) % 2;
      const emitTop = (bucket: Bucket, polygon: Point[], shade = 1) => {
         const offset = bucket.uv.length;
         emit(bucket, polygon, "#ffffff", shade);
         // Match box-top UVs: image left is -X and image top is -Z.
         for (let i = offset; i < bucket.uv.length; i += 2) {
            bucket.uv[i] -= ix;
            bucket.uv[i + 1] = 1 - (bucket.uv[i + 1] - iz);
         }
      };
      const shoreHeight = (level ?? 0.26) + 0.08;
      // Cultivated dirt always carries the tan seed pebbles of soil; other ground keeps its seeded loose rocks.
      const cultivated = !!cell?.vegetation && type === "dirt";
      if (cultivated || ((type === "grass" || type === "dirt") && terrainStoneRank(ix, iz) < stones)) {
         const props = getPropsGeometry(cultivated ? "soil" : type, variant);
         if (props) {
            const positions = props.getAttribute("position"), colors = props.getAttribute("color");
            const count = props.index?.count ?? positions.count;
            for (let i = 0; i < count; i += 3) {
               const indices = [0, 1, 2].map(offset => props.index?.getX(i + offset) ?? i + offset);
               const heights = indices.map(index => cellSurfaceHeight(cell, positions.getX(index) / TILE_SIZE + 0.5,
                  positions.getZ(index) / TILE_SIZE + 0.5, heightAt?.(ix, iz) ?? 0));
               if (level !== undefined && heights.some(height => height < shoreHeight + 0.03)) continue;
               indices.forEach((index, vertex) => {
                  buckets[LOOSE_STONES_BUCKET].positions.push(ix * TILE_SIZE + positions.getX(index),
                     heights[vertex] + positions.getY(index) - CAP_HEIGHT / 2, iz * TILE_SIZE + positions.getZ(index));
                  buckets[LOOSE_STONES_BUCKET].colors.push(colors.getX(index), colors.getY(index), colors.getZ(index));
                  buckets[LOOSE_STONES_BUCKET].uv.push(0, 0);
               });
            }
         }
      }
      if (cell?.profile === "border") {
         const angle = (cell.orientation ?? 0) * Math.PI / 180;
         for (const offset of [-0.45, 0.45]) {
            const x = offset * Math.cos(angle) - 0.55 * Math.sin(angle);
            const z = -offset * Math.sin(angle) - 0.55 * Math.cos(angle);
            rocks.push({ x: ix * TILE_SIZE + x, y: (cell.height ?? 0) + 0.25, z: iz * TILE_SIZE + z,
               sx: 0.9, sy: 0.75, sz: 0.9, shade: 1 });
         }
      }
      for (let z = 0; z < 4; z++) for (let x = 0; x < 4; x++) {
         const a = sample(ix, iz, x / 4, z / 4), b = sample(ix, iz, (x + 1) / 4, z / 4);
         const c = sample(ix, iz, x / 4, (z + 1) / 4), d = sample(ix, iz, (x + 1) / 4, (z + 1) / 4);
         if (cell?.profile === "terrace" && cell.surface) {
            const height = sample(ix, iz, (x + 0.5) / 4, (z + 0.5) / 4)[1];
            for (const p of [a,b,c,d]) p[1] = height;
            // Internal risers make straight, L and concave pieces solid rather than sloping decals.
            for (const [dx,dz] of [[1,0],[0,1]]) {
               if (x+dx >= 4 || z+dz >= 4) continue;
               const next = sample(ix,iz,(x+dx+0.5)/4,(z+dz+0.5)/4)[1];
               if (Math.abs(next-height)<0.001) continue;
               const p = dx ? b : c, q = d, low=Math.min(height,next), high=Math.max(height,next);
               const wall: Point[] = [[p[0],high,p[2],0],[q[0],high,q[2],0],[q[0],low,q[2],0],[p[0],low,p[2],0]];
               if ((dx && height<next) || (dz && height>next)) wall.reverse();
               emit(buckets[2],wall,"#aaa99b",1);
               for(let y=low;y<high-0.05;y+=0.78) {
                  const sy=Math.min(0.82,high-y);
                  blocks.push({x:(p[0]+q[0])/2,y:y+sy/2,z:(p[2]+q[2])/2,sx:dx?0.48:TILE_SIZE/4+0.08,sz:dz?0.48:TILE_SIZE/4+0.08,sy,shade:1});
               }
            }
         }
         const variation = 0.94 + 0.10 * (0.5 + 0.5 * Math.sin(ix * 23 + iz * 41 + x * 13 + z * 7));
         // Winding faces upward; the shared diagonal also defines editor support.
         for (const triangle of [[a, c, b], [b, c, d]]) {
            const dry = level === undefined ? triangle : clip(triangle, p => p[1], shoreHeight, true);
            const wet = level === undefined ? [] : clip(triangle, p => p[1], shoreHeight, false);
            emit(buckets[2], wet, "#c4b88b", variation);
            const botanicalShade = cell?.vegetation ? 0.79 + 0.3 * (0.5 + 0.5 * Math.sin(x * 13 + z * 7 + (triangle[0] === a ? 3 : 8))) : variation;
            if (cell?.vegetation && type === "grass") {
               emit(buckets[grassBucket], clip(dry, p => p[3], 0.5, false), "#ffffff", botanicalShade);
               emitTop(buckets[STONE_TOP_BUCKET + variant % 2], clip(dry, p => p[3], 0.5, true));
            } else if (type === "grass") {
               emit(buckets[grassBucket], clip(dry, p => p[3], 0.5, false), "#ffffff", 1);
               emitTop(buckets[STONE_TOP_BUCKET + variant % 2], clip(dry, p => p[3], 0.5, true));
            } else emitTop(buckets[type === "straw" ? STRAW_TOP_BUCKET + strawVariant : type === "stone" ? STONE_TOP_BUCKET + stoneVariant : DIRT_TOP_BUCKET + dirtVariant], dry);
            if (level !== undefined) {
               // Water retains the original cell footprint so land chips never split the river.
               const waterCorners = triangle[0] === a
                  ? [[x, z], [x, z + 1], [x + 1, z]]
                  : [[x + 1, z], [x, z + 1], [x + 1, z + 1]];
               const waterTriangle = waterCorners.map(([u, v]) => sample(ix, iz, u / 4, v / 4, false));
               emit(buckets[4], clip(waterTriangle, p => p[1], level - 0.025, false), "#ffffff", variation, level);
            }
            // Small stones decorate the actual shoreline, including inserted lakes.
            if (level !== undefined && dry.length && wet.length) {
               const contour = dry.filter(p => Math.abs(p[1] - shoreHeight) < 0.0001);
               if (contour.length === 2) {
                  const [p, q] = contour, length = Math.hypot(p[0] - q[0], p[2] - q[2]);
                  const x = (p[0] + q[0]) / 2, z = (p[2] + q[2]) / 2;
                  if (length > 0.11 && !rocks.some(rock => Math.hypot(rock.x - x, rock.z - z) < 0.38)) {
                     const noise = 0.5 + 0.5 * Math.sin(x * 17 + z * 29);
                     rocks.push({ x, y: shoreHeight - 0.04, z,
                        sx: 0.48 + noise * 0.18, sy: 0.48 + noise * 0.23,
                        sz: 0.48 + noise * 0.18, shade: variation });
                  }
               }
            }
         }
      }
      // Only exposed vertical spans; equal neighbours contribute no internal wall.
      const sides = [
         { dx: 0, dz: -1, a: [0, 0], b: [1, 0], na: [0, 1], nb: [1, 1] },
         { dx: 1, dz: 0, a: [1, 0], b: [1, 1], na: [0, 0], nb: [0, 1] },
         { dx: 0, dz: 1, a: [1, 1], b: [0, 1], na: [1, 0], nb: [0, 0] },
         { dx: -1, dz: 0, a: [0, 1], b: [0, 0], na: [1, 1], nb: [1, 0] },
      ];
      for (const side of sides) for (let s = 0; s < 4; s++) {
         const t = s / 4, end = (s + 1) / 4;
         const at = (a: number[], b: number[], n: number) => [a[0] + (b[0] - a[0]) * n, a[1] + (b[1] - a[1]) * n];
         const uvA = at(side.a, side.b, t), uvB = at(side.a, side.b, end);
         const a = sample(ix, iz, uvA[0], uvA[1]), b = sample(ix, iz, uvB[0], uvB[1]);
         if (cell?.profile === "terrace" && cell.surface) {
            const u=(uvA[0]+uvB[0])/2-side.dx*0.001, v=(uvA[1]+uvB[1])/2-side.dz*0.001;
            a[1]=b[1]=sample(ix,iz,u,v)[1];
         }
         const neighbour = present(ix + side.dx, iz + side.dz);
         const nuvA = at(side.na, side.nb, t), nuvB = at(side.na, side.nb, end);
         const lowA = neighbour ? sample(ix + side.dx, iz + side.dz, nuvA[0], nuvA[1])[1] : -TILE_DEPTH;
         const lowB = neighbour ? sample(ix + side.dx, iz + side.dz, nuvB[0], nuvB[1])[1] : -TILE_DEPTH;
         if (neighbour && gap > 0) {
            // Close the chipped cap sides even when adjacent surfaces share the same height.
            const closing: Point[] = [a, b, [b[0], b[1] - CAP_HEIGHT, b[2], 0], [a[0], a[1] - CAP_HEIGHT, a[2], 0]];
            if (type === "grass") emitWall(wallBucket, closing, t, end); else emitWall(buckets[DIRT_WALL_BUCKET], closing, t, end);
         }
         if (a[1] > lowA + 0.001 || b[1] > lowB + 0.001) {
            const exposed: Point[] = [a, b, [b[0], Math.min(b[1], lowB), b[2], 0], [a[0], Math.min(a[1], lowA), a[2], 0]];
            if (type === "grass") emitWall(wallBucket, exposed, t, end); else emitWall(buckets[DIRT_WALL_BUCKET], exposed, t, end);
            const bottom = Math.max(lowA, lowB), top = Math.min(a[1], b[1]) - 0.12;
            // Paired spans pack much larger stones; vertical courses vary by column.
            const paired = Math.abs(a[1]-b[1])<0.001 && Math.abs(lowA-lowB)<0.001;
            if (!cell?.vegetation && (neighbour || level === undefined) && (!paired || s % 2 === 0)) for (let y = bottom, row=0; y < top - 0.04; row++) {
               const n=0.5+0.5*Math.sin(ix*17+iz*29+s*13+row*7);
               const height=Math.min(0.65+n*0.35,top-y);
               const shift=paired ? TILE_SIZE/8 : 0;
               const tx=(b[0]-a[0])/(TILE_SIZE/4),tz=(b[2]-a[2])/(TILE_SIZE/4);
               const width=(paired ? TILE_SIZE/2 : TILE_SIZE/4)+0.04+n*0.06;
               blocks.push({ x: (a[0]+b[0])/2+tx*shift+side.dx*(0.08+n*0.08), z: (a[2]+b[2])/2+tz*shift+side.dz*(0.08+n*0.08), y:y+height/2,
                  sx:side.dx?0.48+n*0.20:width,sz:side.dz?0.48+n*0.20:width,sy:height+0.025,shade:0.94+n*0.16 });
               if(n>0.6) for(let leaf=0;leaf<3;leaf++) {
                  const cx=(a[0]+b[0])/2+tx*(shift+(leaf-1)*0.07)+side.dx*0.48;
                  const cz=(a[2]+b[2])/2+tz*(shift+(leaf-1)*0.07)+side.dz*0.48;
                  const growth=0.13+leaf*0.06;
                  const moss: Point[]=[[cx-tx*0.045,y+0.035,cz-tz*0.045,0],[cx+tx*0.045,y+0.035,cz+tz*0.045,0],[cx+tx*0.06,y+growth,cz+tz*0.06,0]];
                  emit(buckets[6],moss,"#91a532",1); emit(buckets[6],[...moss].reverse(),"#91a532",1);
               }
               y+=height;
            }
         }
         if (!neighbour && level !== undefined && a[1] < level && b[1] < level) {
            emit(buckets[4], [[a[0], level, a[2], 0], [b[0], level, b[2], 0], b, a], "#ffffff", 1);
         }
         if (a[1] >= shoreHeight && b[1] >= shoreHeight) grid.push(a[0], a[1] + 0.009, a[2], b[0], b[1] + 0.009, b[2]);
      }
      const x = ix * TILE_SIZE, z = iz * TILE_SIZE, half = TILE_SIZE / 2;
      emit(buckets[5], [[x-half,-TILE_DEPTH,z-half,0],[x+half,-TILE_DEPTH,z-half,0],[x+half,-TILE_DEPTH,z+half,0],[x-half,-TILE_DEPTH,z+half,0]], "#756953", 1);
   }
   const lines = new BufferGeometry(); lines.setAttribute("position", new Float32BufferAttribute(grid, 3));
   return { surfaces: buckets.map(geometry), blocks, rocks, lines };
}

function Masonry({ blocks, organic = false }: { blocks: Block[]; organic?: boolean }) {
   const batches=useMemo(() => {
      const variants = organic ? 4 : CLIFF_ROCK_GEOMETRIES.length;
      return CLIFF_ROCK_GEOMETRIES.slice(0, variants).map((_, variant) => blocks.filter((_, i) => i % variants === variant));
   }, [blocks, organic]);
   return <group name={organic ? "bank-rocks" : "sculpted-cliff-rocks"}>{batches.map((batch,variant)=><RockBatch key={variant} blocks={batch} organic={organic} variant={variant} />)}</group>;
}

function RockBatch({ blocks, organic, variant }: { blocks: Block[]; organic: boolean; variant: number }) {
   const ref = useRef<InstancedMesh>(null);
   useLayoutEffect(() => {
      if (!ref.current) return;
      const transform = new Object3D(), color = new Color();
      blocks.forEach((b, i) => {
         transform.position.set(b.x, b.y, b.z); transform.scale.set(b.sx, b.sy, b.sz);
         transform.rotation.set(Math.sin(b.x*23+b.y*17)*0.055, organic ? Math.sin(b.x * 31 + b.z * 17) * 0.55 : Math.sin(b.x*19+b.z*13)*0.05, Math.sin(b.z*13+b.y*7)*0.065); transform.updateMatrix();
         ref.current!.setMatrixAt(i, transform.matrix);
         ref.current!.setColorAt(i, color.set("#ffffff").multiplyScalar(b.shade));
      });
      ref.current.instanceMatrix.needsUpdate = true;
      if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
      ref.current.computeBoundingSphere();
   }, [blocks, organic]);
   return <instancedMesh key={blocks.length} ref={ref} args={[CLIFF_ROCK_GEOMETRIES[variant], wallMaterial, blocks.length]} castShadow receiveShadow />;
}

export default function ModularTerrain(props: TerrainProps) {
   const quality = useTerrainTextureQuality((state) => state.quality);
   const elapsed = useRef(0);
   const materials = useMemo(() => {
      const time = { value: 0 };
      const grasses = Array.from({ length: TILE_VARIANTS }, (_, variant) =>
         tuneTerrainMaterial(new MeshStandardMaterial({ map: getGrassTopTexture(quality, variant % GRASS_TOP_VARIANTS), vertexColors: true, roughness: 1 }), "grass"));
      const walls = Array.from({ length: GRASS_SIDE_VARIANTS }, (_, variant) =>
         tuneTerrainMaterial(new MeshStandardMaterial({ map: getGrassWallTexture(quality, variant), vertexColors: true, roughness: 1 }), "grass"));
      const dirt = Array.from({ length: 2 }, (_, variant) => tuneTerrainMaterial(new MeshStandardMaterial({
         map: getDirtTopTexture(quality, variant), vertexColors: true, roughness: 1,
      }), "dirt"));
      const stone = Array.from({ length: STONE_TEXTURE_VARIANTS }, (_, variant) => tuneTerrainMaterial(new MeshStandardMaterial({
         map: getStoneTopTexture(quality, variant), vertexColors: true, roughness: 1,
      }), "stone"));
      const straw = Array.from({ length: 2 }, (_, variant) => tuneTerrainMaterial(new MeshStandardMaterial({
         map: getStrawTopTexture(quality, variant), vertexColors: true, roughness: 1,
      }), "straw"));
      const dirtWall = tuneTerrainMaterial(new MeshStandardMaterial({ map: getDirtWallTexture(quality), vertexColors: true, roughness: 1 }), "dirt");
      [...grasses, ...walls, ...dirt, ...stone, dirtWall, ...straw].forEach(m => sharedMaps.add(m.map!));
      const path = new MeshStandardMaterial({ vertexColors: true, roughness: 1 });
      const rock = new MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true });
      const soil = rock.clone();
      const rim = new MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true });
      const water = new MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.04, transparent: true, opacity: 0.70, depthWrite: false });
      water.userData.flowUniform = time;
      water.onBeforeCompile = shader => {
         shader.uniforms.riverTime = time;
         shader.vertexShader = "uniform float riverTime;\nvarying vec3 riverWorld;\n" + shader.vertexShader;
         shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
            riverWorld = position;
            transformed.y += 0.009 * sin(position.x * 3.1 + position.z * 2.3 - riverTime * 1.7);
         `);
         shader.fragmentShader = `uniform float riverTime;
            varying vec3 riverWorld;
            vec2 riverHash(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1,311.7)), dot(p,vec2(269.5,183.3)))) * 43758.5453); }
            vec3 riverCells(vec2 p) {
               vec2 cell = floor(p), f = fract(p); float nearD = 9.0; float farD = 9.0; float tint = 0.0;
               for (int y=-1; y<=1; y++) for (int x=-1; x<=1; x++) {
                  vec2 offset = vec2(float(x), float(y)); vec2 hash = riverHash(cell + offset);
                  vec2 site = offset + 0.5 + 0.3 * sin(riverTime * 0.65 + 6.2831 * hash);
                  float d = length(site - f);
                  if (d < nearD) { farD = nearD; nearD = d; tint = hash.x; } else farD = min(farD, d);
               }
               return vec3(nearD, farD, tint);
            }
         ` + shader.fragmentShader;
         shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `
            // World-space cells remain continuous at every modular seam.
            vec2 flow = riverWorld.xz * 3.0 - riverTime * vec2(0.02, 0.19);
            vec3 cells = riverCells(flow);
            float edge = 1.0 - smoothstep(0.008, 0.035, cells.y - cells.x);
            float foam = edge * smoothstep(0.18, 0.6, sin(flow.x * 0.7 + flow.y * 0.9) * 0.5 + 0.5);
            diffuseColor.rgb = mix(vec3(0.005, 0.28, 0.63), vec3(0.015, 0.68, 0.86), cells.z);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.83, 0.98, 1.0), foam * 0.45);
            diffuseColor.a = mix(0.66, 0.93, foam);
         `);
      };
      water.customProgramCacheKey = () => "illustrated-river-v2";
      const pebbles = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
      return [grasses[0], path, rock, soil, water, soil, rim, ...grasses.slice(1), pebbles, ...walls, ...dirt, ...stone, dirtWall, ...straw];
   }, [quality]);
   const { tiles, cellAt, heightAt, tileType, includeCell, stones, gap } = props;
   const built = useMemo(() => buildTerrain({ tiles, cellAt, heightAt, tileType, includeCell, stones, gap }), [tiles, cellAt, heightAt, tileType, includeCell, stones, gap]);
   const wildlife = useMemo(() => aquaticPlacements({ tiles, cellAt, includeCell }), [tiles, cellAt, includeCell]);
   useFrame((_, delta) => { elapsed.current += delta; setRiverTime(materials[4], elapsed.current); });
   useEffect(() => () => { built.surfaces.forEach(g => g.dispose()); built.lines.dispose(); }, [built]);
   useEffect(() => () => { new Set(materials).forEach(m => { if (m.map && !sharedMaps.has(m.map)) m.map.dispose(); m.dispose(); }); }, [materials]);
   return <group name="illustrated-terrain">
      <TerrainVegetation {...props} />
      {built.surfaces.map((g, i) => <mesh key={i} geometry={g} material={materials[i]} receiveShadow castShadow={i !== 4} />)}
      <Masonry blocks={built.blocks} />
      <Masonry blocks={built.rocks} organic />
      <RiverPlants tiles={tiles} cellAt={cellAt} includeCell={includeCell} platforms={wildlife.platforms} />
      <AquaticWildlife fish={wildlife.fish} frogs={wildlife.frogs} />
   </group>;
}

function setRiverTime(material: MeshStandardMaterial, seconds: number) {
   material.userData.flowUniform.value = seconds;
}
