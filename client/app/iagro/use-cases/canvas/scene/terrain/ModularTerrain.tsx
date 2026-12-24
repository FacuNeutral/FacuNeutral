import DiagnosticTerrain from "../../development/debug/DiagnosticTerrain";
import { use, useCallback } from "react";
import { useCanvasDebug } from "../../development/debug/debugOptions";
import { createWaterMaterial, setWaterTime } from "../../shared/waterMaterial";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Color, InstancedMesh, MeshStandardMaterial, Object3D, type Texture } from "three";
import type { TerrainProps } from "./Terrain";
import RiverPlants from "./RiverPlants";
import StonePaving from "./StonePaving";
import { paintedStoneMaterial } from "../../shared/paintedStoneMaterial";
import TerrainVegetation from "./TerrainVegetation";
import AquaticWildlife from "../../objects/environmental/aquatic-wildlife/AquaticWildlife";
import { aquaticPlacements } from "./aquaticPlacements";
import { CLIFF_ROCK_GEOMETRIES } from "./cliffRockGeometry";
import { getDirtTopTexture, getDirtWallTexture, getStoneTopTexture, STONE_TEXTURE_VARIANTS, getGrassTopTexture, getGrassWallTexture, GRASS_SIDE_VARIANTS, GRASS_TOP_VARIANTS, TILE_VARIANTS } from "./groundTextures";
import { useTerrainTextureQuality } from "../../state/terrainTextureQuality";
import { tuneTerrainMaterial } from "../../state/terrainTextureTuning";
import { buildTerrain, STRAW_TOP_BUCKET, type Block } from "./buildTerrain";
import { requestTerrainPackage, restoreTerrainPackage, useTerrainCacheGeneration } from "../../core/prebuiltTerrain";

const sharedMaps = new Set<Texture>();
const wallMaterial = paintedStoneMaterial();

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
         const tone = 0.5 + 0.5 * Math.sin(b.x * 13.7 + b.z * 31.1);
         ref.current!.setColorAt(i, color.set("#edf0f3").lerp(new Color("#f2e8dc"), tone).multiplyScalar(b.shade));
      });
      ref.current.instanceMatrix.needsUpdate = true;
      if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
      ref.current.computeBoundingSphere();
   }, [blocks, organic]);
   return <instancedMesh key={blocks.length} ref={ref} args={[CLIFF_ROCK_GEOMETRIES[variant], wallMaterial, blocks.length]} castShadow={false} receiveShadow />;
}

type ModularTerrainProps = TerrainProps & { prebuiltKey?: string; waterPalette?: "tuned" | "original" };

function ModularTerrainContent(props: ModularTerrainProps) {
   const debug = useCanvasDebug();
   const { includeCell: originalIncludeCell, cellAt: originalCellAt } = props;
   const dryWater = debug?.dryWater;
   const includeDebugCell = useCallback((x: number, z: number) => (!originalIncludeCell || originalIncludeCell(x, z)) && (!dryWater || originalCellAt?.(x, z)?.waterLevel === undefined), [originalIncludeCell, originalCellAt, dryWater]);
   const savedQuality = useTerrainTextureQuality((state) => state.quality);
   const quality = debug?.textureQuality && debug.textureQuality !== "original" ? debug.textureQuality : savedQuality;
   const { tiles, cellAt, heightAt, tileType, stones, gap, relief, seed, prebuiltKey } = props;
   const includeCell = debug ? includeDebugCell : originalIncludeCell;
   const usePrebuilt = prebuiltKey && !debug?.plainGround && !dryWater && !debug?.disablePrebuiltCache
      && new URLSearchParams(location.search).get("terrainCache") !== "off";
   const inputs = useMemo(() => ({ tiles, cellAt, heightAt, tileType, includeCell, stones, gap, relief, seed }),
      [tiles, cellAt, heightAt, tileType, includeCell, stones, gap, relief, seed]);
   const generation = useTerrainCacheGeneration();
   const request = useMemo(() => usePrebuilt ? requestTerrainPackage(prebuiltKey, generation) : null, [usePrebuilt, prebuiltKey, generation]);
   const bytes = request ? use(request) : null;
   const materials = useMemo(() => {
      if (debug?.plainGround) {
         const plain = new MeshStandardMaterial({ color: "#579447", roughness: 1 });
         const result = Array.from({ length: STRAW_TOP_BUCKET + 2 }, () => plain);
         result[4] = createWaterMaterial(props.waterPalette);
         return result;
      }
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
      const straw = Array.from({ length: 2 }, () => tuneTerrainMaterial(new MeshStandardMaterial({
         color: "#604126", vertexColors: true, roughness: 1,
      }), "straw"));
      const dirtWall = tuneTerrainMaterial(new MeshStandardMaterial({ map: getDirtWallTexture(quality), vertexColors: true, roughness: 1 }), "dirt");
      [...grasses, ...walls, ...dirt, ...stone, dirtWall, ...straw].forEach(m => { if (m.map) sharedMaps.add(m.map); });
      const path = new MeshStandardMaterial({ vertexColors: true, roughness: 1 });
      const rock = new MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true });
      const soil = rock.clone();
      const rim = new MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true });
      const water = createWaterMaterial(props.waterPalette);
      const pebbles = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
      return [grasses[0], path, rock, soil, water, soil, rim, ...grasses.slice(1), pebbles, ...walls, ...dirt, ...stone, dirtWall, ...straw];
   }, [quality, debug?.plainGround, props.waterPalette]);
   const { built, plants } = useMemo(() => {
      // The timestamp only records diagnostics; it never affects render inputs.
      // eslint-disable-next-line react-hooks/purity
      const start = performance.now();
      const restored = restoreTerrainPackage(bytes);
      const built = restored?.terrain ?? buildTerrain(inputs);
      if (prebuiltKey) performance.measure("canvas-terrain-geometry", { start, detail: { prebuilt: !!restored } });
      return { built, plants: restored?.plants };
   }, [bytes, inputs, prebuiltKey]);
   const wildlife = useMemo(() => aquaticPlacements({ tiles, cellAt, includeCell }), [tiles, cellAt, includeCell]);
   useFrame(({ clock }) => setWaterTime(materials[4], clock.elapsedTime));
   useEffect(() => () => { built.surfaces.forEach(g => g.dispose()); built.lines.dispose(); }, [built]);
   useEffect(() => () => { new Set(materials).forEach(m => { if (m.map && !sharedMaps.has(m.map)) m.map.dispose(); m.dispose(); }); }, [materials]);
   return <group name="illustrated-terrain">
      {!debug?.plainGround && <StonePaving {...props} includeCell={includeCell} />}
      {!debug?.plainGround && !debug?.hiddenLayers.includes("environment") && <TerrainVegetation {...props} includeCell={includeCell} prebuiltPlacements={plants} />}
      {built.surfaces.map((g, i) => (!debug?.plainGround || i === 4) && <mesh key={i} geometry={g} material={materials[i]} receiveShadow castShadow={false} />)}
      {!debug?.plainGround && <Masonry blocks={built.blocks} />}
      {!debug?.hideBorders && !debug?.plainGround && !debug?.hiddenLayers.includes("environment") && <Masonry blocks={built.rocks} organic />}
      {!debug?.hiddenLayers.includes("environment") && !debug?.hiddenGroups.includes("river-plants") && <RiverPlants tiles={tiles} cellAt={cellAt} includeCell={includeCell} platforms={wildlife.platforms} />}
      {!debug?.hiddenLayers.includes("entities") && !debug?.hiddenGroups.includes("aquatic-wildlife") && <AquaticWildlife fish={wildlife.fish} frogs={wildlife.frogs} />}
   </group>;
}

export default function ModularTerrain(props: ModularTerrainProps) {
   const debug = useCanvasDebug();
   if (debug?.plainGround) return <><DiagnosticTerrain {...props} />{!debug.dryWater && <ModularTerrainContent {...props} />}</>;
   return <><ModularTerrainContent {...props} />{debug?.dryWater && <DiagnosticTerrain {...props} waterOnly />}</>;
}
