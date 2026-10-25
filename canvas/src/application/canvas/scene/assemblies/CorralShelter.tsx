import { Html } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { House } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { MathUtils, type Mesh } from "three";
import { buildCorralFloor, buildCorralRoof } from "../../objects/primary/enclosure/corralRoofModel";
import { DEFAULT_HOUSE_ROOM, useHouseInterior } from "../../state/houseInterior";
import { tuneTerrainMaterial } from "../../state/terrainTextureTuning";
import type { CorralLayout } from "./corralLayout";

export default function CorralShelter({ layout, previewInside }: { layout: CorralLayout; previewInside?: boolean }) {
   const canvas = useThree(state => state.gl.domElement);
   const portal = useMemo(() => ({ current: canvas.parentElement! }), [canvas]);
   const settings = useHouseInterior(state => state.rooms[layout.id] ?? DEFAULT_HOUSE_ROOM);
   const update = useHouseInterior(state => state.update);
   const inside = previewInside ?? settings.inside;
   const progress = useRef(inside ? 1 : 0), roof = useRef<Mesh>(null);
   const compactRef = useRef(useThree(state => state.camera.zoom) < 56);
   const [compact, setCompact] = useState(compactRef.current);
   const rotated = layout.width > layout.depth;
   const model = useMemo(() => buildCorralRoof(Math.min(layout.width, layout.depth), Math.max(layout.width, layout.depth)), [layout.width, layout.depth]);
   const floor = useMemo(() => {
      const model = buildCorralFloor(layout.width, layout.depth);
      model.material.userData.corralPaint = "floor";
      model.material.userData.labPreview = true;
      tuneTerrainMaterial(model.material, "enclosure");
      return model;
   }, [layout.width, layout.depth]);
   useEffect(() => () => { floor.geometry.dispose(); floor.material.dispose(); }, [floor]);
   const material = useMemo(() => {
      const copy = model.material.clone();
      // As with the house, appearance wrappers must not clone an animated material.
      copy.userData.labPreview = true;
      copy.userData.corralPaint = "roof";
      tuneTerrainMaterial(copy, "enclosure");
      copy.alphaHash = true; copy.transparent = false; copy.depthWrite = true;
      copy.opacity = inside ? 0 : 1;
      return copy;
      // Initial opacity only; the frame loop owns subsequent transitions.
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [model]);
   useEffect(() => () => { model.geometry.dispose(); model.material.dispose(); material.dispose(); }, [model, material]);
   useFrame(({ camera }, delta) => {
      const next = camera.zoom < 56;
      if (compactRef.current !== next) { compactRef.current = next; setCompact(next); }
      progress.current = MathUtils.clamp(progress.current + (inside ? 1 : -1) * Math.min(delta, .1) / 1.15, 0, 1);
      const opacity = 1 - MathUtils.smoothstep(progress.current, 0, 1);
      material.opacity = opacity;
      if (roof.current) { roof.current.visible = opacity > 0; roof.current.castShadow = opacity > .5; }
   });
   return <group name="corral-shelter">
      <mesh name="corral-board-floor" position={[layout.x, (layout.floorY ?? 0) - .034, layout.z]} geometry={floor.geometry} material={floor.material} dispose={null} receiveShadow />
      <mesh ref={roof} name="corral-gambrel-roof" position={[layout.x, layout.eave - .025, layout.z]} rotation={[0, rotated ? Math.PI / 2 : 0, 0]}
         geometry={model.geometry} material={material} dispose={null} visible={!inside} castShadow receiveShadow />
      {previewInside === undefined && <Html portal={portal} position={layout.control} center zIndexRange={[20, 10]}>
         <button type="button" aria-label={inside ? "Ocultar interior del corral" : "Mostrar interior del corral"} title={inside ? "Ocultar interior del corral" : "Mostrar interior del corral"} aria-pressed={inside}
            className={`flex items-center justify-center gap-2 whitespace-nowrap rounded-full border border-primary/40 bg-slate-950/45 text-sm text-primary shadow-lg backdrop-blur-sm transition-colors hover:bg-slate-950/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${compact ? "h-8 w-8" : "h-10 w-[164px]"}`}
            onPointerDown={event => event.stopPropagation()} onWheel={event => event.stopPropagation()}
            onClick={event => { event.stopPropagation(); update(layout.id, { inside: !inside }); }}>
            {inside ? <House size={compact ? 16 : 20} className="shrink-0" aria-hidden="true" /> :
               <svg width={compact ? 16 : 20} height={compact ? 16 : 20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="shrink-0" aria-hidden="true">
                  <path d="m3 16 9-5 9 5-9 5Z" fill="currentColor" fillOpacity={0.12} />
                  <path d="M3 16V7l9-5 9 5v9M12 2v9" />
               </svg>}
            {!compact && <span className="text-white">{inside ? "Ocultar interior" : "Mostrar interior"}</span>}
         </button>
      </Html>}
   </group>;
}
