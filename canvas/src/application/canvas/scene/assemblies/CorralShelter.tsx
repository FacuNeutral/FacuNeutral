import { InfraredResultContext } from "../../environment/effects/infraredVision";
import { Html } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { House } from "lucide-react";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { MathUtils, type Mesh } from "three";
import { buildCorralFloor, buildCorralRoof } from "../../objects/primary/enclosure/corralRoofModel";
import { DEFAULT_HOUSE_ROOM, useHouseInterior } from "../../state/houseInterior";
import { CorralHeatContext, tintCorralHeat, tuneTerrainMaterial } from "../../state/terrainTextureTuning";
import type { CorralLayout } from "./corralLayout";

export default function CorralShelter({ layout, previewInside }: { layout: CorralLayout; previewInside?: boolean }) {
   const resultMode = useContext(InfraredResultContext);
   const heat = useContext(CorralHeatContext);
   const [hovered, setHovered] = useState(false);
   const canvas = useThree(state => state.gl.domElement);
   const portal = useMemo(() => ({ current: canvas.parentElement! }), [canvas]);
   const settings = useHouseInterior(state => state.rooms[layout.id] ?? DEFAULT_HOUSE_ROOM);
   const update = useHouseInterior(state => state.update);
   const inside = previewInside ?? settings.inside;
   const progress = useRef(inside ? 1 : 0), roof = useRef<Mesh>(null);
   const compactRef = useRef(useThree(state => state.camera.zoom) < 56);
   const [compact, setCompact] = useState(compactRef.current);
   const expanded = resultMode ? hovered : !compact;
   const rotated = layout.width > layout.depth;
   const model = useMemo(() => buildCorralRoof(Math.min(layout.width, layout.depth), Math.max(layout.width, layout.depth)), [layout.width, layout.depth]);
   const floor = useMemo(() => {
      const model = buildCorralFloor(layout.width, layout.depth);
      model.material.userData.corralPaint = "floor";
      model.material.userData.labPreview = true;
      tuneTerrainMaterial(model.material, "enclosure");
      if (heat) tintCorralHeat(model.material, heat);
      return model;
   }, [layout.width, layout.depth, heat]);
   useEffect(() => () => { floor.geometry.dispose(); floor.material.dispose(); }, [floor]);
   const material = useMemo(() => {
      const copy = model.material.clone();
      // As with the house, appearance wrappers must not clone an animated material.
      copy.userData.labPreview = true;
      copy.userData.corralPaint = "roof";
      tuneTerrainMaterial(copy, "enclosure");
      if (heat) tintCorralHeat(copy, heat);
      copy.alphaHash = true; copy.transparent = false; copy.depthWrite = true;
      copy.opacity = inside ? 0 : 1;
      return copy;
      // Initial opacity only; the frame loop owns subsequent transitions.
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [model, heat]);
   useEffect(() => () => { model.geometry.dispose(); model.material.dispose(); }, [model]);
   useEffect(() => () => material.dispose(), [material]);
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
            style={{ transform: "scale(0.91)", gap: expanded ? 8 : 0, transition: "width 300ms cubic-bezier(0.22, 1, 0.36, 1), height 300ms cubic-bezier(0.22, 1, 0.36, 1), gap 300ms ease, background-color 150ms ease" }}
            onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
            className={`flex items-center justify-center overflow-hidden whitespace-nowrap rounded-md border bg-slate-950/45 text-sm ${resultMode ? "border-slate-400/40 text-slate-400" : "border-primary/40 text-primary"} shadow-lg backdrop-blur-sm hover:bg-slate-950/65 focus-visible:outline-none focus-visible:ring-2 ${resultMode ? "focus-visible:ring-slate-400" : "focus-visible:ring-primary"} ${!expanded ? "h-8 w-8" : "h-10 w-[164px]"}`}
            onPointerDown={event => event.stopPropagation()} onWheel={event => event.stopPropagation()}
            onClick={event => { event.stopPropagation(); update(layout.id, { inside: !inside }); }}>
            {inside ? <House size={20} className="shrink-0" aria-hidden="true" /> :
               <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="shrink-0" aria-hidden="true">
                  <path d="m3 16 9-5 9 5-9 5Z" fill="currentColor" fillOpacity={0.12} />
                  <path d="M3 16V7l9-5 9 5v9M12 2v9" />
               </svg>}
            <span aria-hidden={!expanded} className={`overflow-hidden ${resultMode ? "text-slate-300" : "text-white"}`} style={{ maxWidth: expanded ? 124 : 0, opacity: expanded ? 1 : 0, transform: expanded ? "translateX(0)" : "translateX(-6px)", transition: "max-width 300ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease, transform 300ms ease" }}>{inside ? "Ocultar interior" : "Mostrar interior"}</span>
         </button>
      </Html>}
   </group>;
}
