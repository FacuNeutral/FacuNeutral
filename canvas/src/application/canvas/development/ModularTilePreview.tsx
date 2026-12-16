import { Suspense, useCallback, useMemo } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import ModularTerrain from "../scene/terrain/ModularTerrain";
import { createModularTile, type ModularTileId } from "../scene/terrain/modularTilePresets";
import { CappedFrameLoop } from "../core/CanvasViewport";

/** A shared neutral rig lets the editor inspect actual geometry before placing a tile. */
export default function ModularTilePreview({ id, orientation, growth = 0 }: { id: ModularTileId; orientation: 0 | 90 | 180 | 270; growth?: 0 | 1 | 2 | 3 }) {
   const cell=useMemo(()=>createModularTile(id,orientation,growth),[id,orientation,growth]);
   const cellAt=useCallback(()=>cell,[cell]);
   const heightAt=useCallback(()=>cell.height!,[cell]);
   const tileType=useCallback(()=>cell.type!,[cell]);
   const offset=cell.vegetation ? -0.13 : -(Math.max(...cell.surface!)-0.55)/2;
   const zoom=Math.min(78,145/(Math.max(...cell.surface!)+0.55));
   return <div style={{height:230,borderRadius:8,overflow:"hidden",background:"#858781"}} aria-label="Vista 3D de la pieza modular">
      <Canvas key={id} frameloop="never" orthographic shadows dpr={1} camera={{position:[4,3,4],zoom,near:0.1,far:50}}>
         <CappedFrameLoop active />
         <color attach="background" args={["#858781"]} />
         <ambientLight intensity={1.5} /><directionalLight position={[-3,6,4]} intensity={2.8} castShadow />
         <OrbitControls enablePan={false} minZoom={35} maxZoom={200} />
         <Suspense fallback={null}><group position={[0,offset,0]}><ModularTerrain tiles={1} cellAt={cellAt} heightAt={heightAt} tileType={tileType} /></group></Suspense>
      </Canvas>
   </div>;
}
