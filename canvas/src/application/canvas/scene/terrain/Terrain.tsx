import DiagnosticTerrain from "../../development/debug/DiagnosticTerrain";
import { useCanvasDebug } from "../../development/debug/debugOptions";
//* @type Component
//* @context Canvas
//* @utility Square terrain of beveled cube tiles; each tile has its own ground type, variant and column height. Tile (0, 0) is centered at the origin.

import { useLayoutEffect, useMemo, useRef } from "react";
import { MeshStandardMaterial, Object3D, type InstancedMesh, type Material } from "three";
import { getCapGeometry, getColumnGeometry, getPropsGeometry } from "./groundGeometry";
import { getDirtTopTexture, getDirtWallTexture, getStoneTopTexture, stoneGrassMask, STONE_TEXTURE_VARIANTS, getGrassColumnTexture, getGrassSideTexture, getGrassTopTexture, GRASS_SIDE_VARIANTS, GRASS_TOP_VARIANTS, TILE_VARIANTS } from "./groundTextures";
import { useTerrainTextureQuality, type TextureQuality } from "../../state/terrainTextureQuality";
import { tintGrassDecoration, tuneTerrainMaterial } from "../../state/terrainTextureTuning";
import { CAP_HEIGHT, DEFAULT_TILE_GAP, MAX_TILE_GAP, MAX_TILES, TILE_DEPTH, TILE_SIZE, type GroundTileType, type TerrainRelief } from "./terrain.types";
import { tileHeight } from "./terrainHeight";
import type { PathStoneSettings, TerrainCell } from "../../data/scenarioSchema";
import TerrainVegetation from "./TerrainVegetation";
import StonePaving from "./StonePaving";
import { terrainGrassVariant, terrainStrawVariant, terrainVariant, terrainSideVariant, terrainStoneRank } from "./terrainVariation";

export interface TerrainProps {
   /** Tiles per side (clamped to 1..MAX_TILES). */
   tiles: number;
   includeCell?: (ix: number, iz: number) => boolean;
   heightAt?: (ix: number, iz: number) => number;
   cellAt?: (ix: number, iz: number) => TerrainCell | undefined;
   relief?: TerrainRelief;
   /** Ground type of the tile at grid offset (ix, iz) from the origin tile. */
   tileType: (ix: number, iz: number) => GroundTileType;
   /** Changes the shape of mountains and ridges. */
   seed?: number;
   /** Largest space between neighbouring tiles, 0 to MAX_TILE_GAP. */
   gap?: number;
   /** Loose stones on grass and dirt tiles, 0 (none) to 1 (most, the default). */
   stones?: number;
   /** Small path stones and their optional plant details. */
   pathStones?: PathStoneSettings;
}

interface TileInstance {
   x: number;
   z: number;
   height: number;
   variant: number;
   /** Grass only: side wall variant paired with the top. */
   sideVariant: number;
   /** Stable 0..1 value: the tile shows its stones while it is below the stone density. */
   stoneRank: number;
}

/** Share of the tile width covered by the top layer: all tiles share the same size, with no gaps. */
const CAP_FILL: Record<GroundTileType, number> = { grass: 1, dirt: 1, stone: 1, soil: 1, straw: 1 };

/** The dirt column stays slightly narrower than the top layer, in proportion to the tile gap. */
const COLUMN_INSET_RATIO = 0.7;

// Shared by every instance and never disposed.
const capMaterials = new Map<string, Material | Material[]>();
const columnMaterials = new Map<string, MeshStandardMaterial>();
let propsMaterial: MeshStandardMaterial | undefined;

// Box face order: +x, -x, +y (top), -y, +z, -z.
/** Grass tiles combine one top and one side variant per batch; other types use a single variant index. */
const variantCount = (type: GroundTileType) => type === "grass" ? GRASS_TOP_VARIANTS * GRASS_SIDE_VARIANTS : type === "stone" ? STONE_TEXTURE_VARIANTS : type === "straw" ? 2 : TILE_VARIANTS;
const grassVariantIndex = (top: number, side: number) => (top % GRASS_TOP_VARIANTS) * GRASS_SIDE_VARIANTS + (side % GRASS_SIDE_VARIANTS);

function getCapMaterial(type: GroundTileType, variant: number, quality: TextureQuality) {
   const key = `${type}-${variant}-${quality}`;
   let material = capMaterials.get(key);
   if (!material) {
      if (type === "grass") {
         const grassTop = tuneTerrainMaterial(new MeshStandardMaterial({ map: getGrassTopTexture(quality, Math.floor(variant / GRASS_SIDE_VARIANTS)), roughness: 1 }), "grass");
         const grassSide = tuneTerrainMaterial(new MeshStandardMaterial({ map: getGrassSideTexture(quality, variant % GRASS_SIDE_VARIANTS), roughness: 1 }), "grass");
         material = [grassSide, grassSide, grassTop, grassSide, grassSide, grassSide];
         capMaterials.set(key, material);
         return material;
      }
      const top = tuneTerrainMaterial(new MeshStandardMaterial({
         color: type === "straw" ? "#604126" : "#ffffff",
         map: type === "straw" ? null : type === "stone" ? getStoneTopTexture(quality, variant) : getDirtTopTexture(quality, variant), roughness: 1,
      }), type === "straw" ? "straw" : type === "stone" ? "stone" : "dirt");
      const side = tuneTerrainMaterial(new MeshStandardMaterial({ color: type === "straw" ? "#604126" : "#ffffff", map: type === "straw" ? null : type === "stone" ? getStoneTopTexture(quality, variant % 2) : getDirtWallTexture(quality), roughness: 1 }), type === "straw" ? "straw" : type === "stone" ? "stone" : "dirt");
      material = [side, side, top, side, side, side];
      capMaterials.set(key, material);
   }
   return material;
}

function getColumnMaterial(type: GroundTileType, quality: TextureQuality) {
   const key = `${type}-${quality}`;
   let material = columnMaterials.get(key);
   if (!material) {
      material = new MeshStandardMaterial({ map: type === "grass" ? getGrassColumnTexture(quality) : getDirtWallTexture(quality), roughness: 1 });
      // Repeat the wall texture once per tile of height instead of stretching it over tall columns.
      material.onBeforeCompile = (shader) => {
         shader.vertexShader = shader.vertexShader.replace(
            "#include <uv_vertex>",
            `#include <uv_vertex>\n#if defined(USE_MAP) && defined(USE_INSTANCING)\nvMapUv.y *= length(instanceMatrix[1].xyz) / ${TILE_SIZE.toFixed(2)};\n#endif`,
         );
      };
      material.customProgramCacheKey = () => key;
      tuneTerrainMaterial(material, type === "grass" ? "grass" : "dirt");
      columnMaterials.set(key, material);
   }
   return material;
}

function getPropsMaterial() {
   propsMaterial ??= tintGrassDecoration(new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
   return propsMaterial;
}

const dummy = new Object3D();

function ColumnBatch({ type, tiles, castShadow, gap, quality }: { type: GroundTileType; tiles: TileInstance[]; castShadow: boolean; gap: number; quality: TextureQuality }) {
   const ref = useRef<InstancedMesh>(null);

   useLayoutEffect(() => {
      const mesh = ref.current;
      if (!mesh) return;
      const width = TILE_SIZE * CAP_FILL[type] - gap * COLUMN_INSET_RATIO;
      tiles.forEach(({ x, z, height }, index) => {
         // Starts at the bottom of the top layer so the column never pokes through its chipped walls.
         const top = height - CAP_HEIGHT + 0.01;
         const total = top + TILE_DEPTH;
         dummy.position.set(x, top - total / 2, z);
         dummy.scale.set(width, total, width);
         dummy.updateMatrix();
         mesh.setMatrixAt(index, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingBox(); mesh.computeBoundingSphere();
   }, [tiles, type, gap]);

   return (
      <instancedMesh key={tiles.length} ref={ref} args={[undefined, undefined, tiles.length]} geometry={getColumnGeometry()} material={getColumnMaterial(type, quality)} castShadow={castShadow} receiveShadow />
   );
}

function CapBatch({ type, variant, tiles, castShadow, gap, stones, quality }: { type: GroundTileType; variant: number; tiles: TileInstance[]; castShadow: boolean; gap: number; stones: number; quality: TextureQuality }) {
   const capRef = useRef<InstancedMesh>(null);
   const propsRef = useRef<InstancedMesh>(null);
   const props = getPropsGeometry(type, variant);

   useLayoutEffect(() => {
      const meshes = [capRef.current, propsRef.current];
      const fill = CAP_FILL[type];
      const limited = type === "grass" || type === "dirt";
      tiles.forEach(({ x, z, height, stoneRank }, index) => {
         dummy.position.set(x, height - CAP_HEIGHT / 2, z);
         dummy.scale.set(fill, 1, fill);
         dummy.updateMatrix();
         capRef.current?.setMatrixAt(index, dummy.matrix);
         if (limited && stoneRank >= stones) dummy.scale.setScalar(0);
         dummy.updateMatrix();
         propsRef.current?.setMatrixAt(index, dummy.matrix);
      });
      for (const mesh of meshes) if (mesh) { mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingBox(); mesh.computeBoundingSphere(); }
   }, [tiles, type, stones]);

   return (
      <>
         <instancedMesh
            key={tiles.length}
            ref={capRef}
            args={[undefined, undefined, tiles.length]}
            geometry={getCapGeometry(type, gap) ?? undefined}
            material={getCapMaterial(type, variant, quality)}
            castShadow={castShadow}
            receiveShadow
         />
         {props && (
            <instancedMesh
               key={`props-${tiles.length}`}
               ref={propsRef}
               args={[props, getPropsMaterial(), tiles.length]}
               castShadow={castShadow}
               receiveShadow
            />
         )}
      </>
   );
}

function TerrainContent({ tiles, heightAt, cellAt, includeCell, relief = "flat", tileType, seed = 1, gap: gapProp = DEFAULT_TILE_GAP, stones: stonesProp = 1, pathStones }: TerrainProps) {
   const stones = Math.max(0, Math.min(1, stonesProp));
   const gap = Math.max(0, Math.min(MAX_TILE_GAP, gapProp));
   const count = Math.max(1, Math.min(MAX_TILES, Math.round(tiles)));
   const debug = useCanvasDebug();
   const savedQuality = useTerrainTextureQuality((state) => state.quality);
   const quality = debug?.textureQuality && debug.textureQuality !== "original" ? debug.textureQuality : savedQuality;

   const batches = useMemo(() => {
      const groups = new Map<GroundTileType, TileInstance[]>();
      const start = -Math.floor(count / 2);
      const isGrass = (x: number, z: number) => x >= start && z >= start && x < start + count && z < start + count
         && cellAt?.(x, z)?.present !== false && (!includeCell || includeCell(x, z)) && tileType(x, z) === "grass";
      for (let ix = start; ix < start + count; ix++) {
         for (let iz = start; iz < start + count; iz++) {
            if (cellAt?.(ix, iz)?.present === false || (includeCell && !includeCell(ix, iz))) continue;
            const type = tileType(ix, iz);
            const paintedVariant = cellAt?.(ix, iz)?.textureVariant;
            const list = groups.get(type) ?? [];
            const automaticVariant = type === "grass" ? terrainGrassVariant(ix, iz) : type === "straw" ? terrainStrawVariant(ix, iz) : type === "stone" ? stoneGrassMask(ix, iz, isGrass) * 2 + terrainVariant(ix, iz) % 2 : terrainVariant(ix, iz);
            const topVariantCount = type === "grass" ? GRASS_TOP_VARIANTS : variantCount(type);
            list.push({ x: ix * TILE_SIZE, z: iz * TILE_SIZE, height: heightAt?.(ix, iz) ?? tileHeight(relief, ix, iz, seed), variant: paintedVariant === undefined ? automaticVariant : paintedVariant % topVariantCount, sideVariant: terrainSideVariant(ix, iz, paintedVariant ?? automaticVariant), stoneRank: terrainStoneRank(ix, iz) });
            groups.set(type, list);
         }
      }
      return [...groups.entries()].map(([type, list]) => ({
         type,
         list,
         variants: Array.from({ length: variantCount(type) }, (_, variant) =>
            list.filter((tile) => (type === "grass" ? grassVariantIndex(tile.variant, tile.sideVariant) : tile.variant) === variant)),
      }));
   }, [count, relief, tileType, seed, heightAt, cellAt, includeCell]);

   // Ground receives entity/structure shadows without adding another terrain shadow draw.
   const castShadow = false;

   return (
      <group name="terrain">
         <TerrainVegetation tiles={count} heightAt={heightAt} cellAt={cellAt} includeCell={includeCell} relief={relief} tileType={tileType} seed={seed} />
         <StonePaving tiles={count} heightAt={heightAt} cellAt={cellAt} includeCell={includeCell} tileType={tileType} seed={seed} pathStones={pathStones} />
         {batches.map(({ type, list, variants }) => (
            <group key={type}>
               <ColumnBatch type={type} tiles={list} castShadow={castShadow} gap={gap} quality={quality} />
               {variants.map((variantTiles, variant) =>
                  variantTiles.length ? <CapBatch key={variant} type={type} variant={variant} tiles={variantTiles} castShadow={castShadow} gap={gap} stones={stones} quality={quality} /> : null,
               )}
            </group>
         ))}
      </group>
   );
}



export default function Terrain(props: TerrainProps) {
   const debug = useCanvasDebug();
   return debug?.plainGround ? <DiagnosticTerrain {...props} /> : <TerrainContent {...props} />;
}
