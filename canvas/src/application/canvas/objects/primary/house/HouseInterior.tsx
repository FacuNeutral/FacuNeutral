import { InfraredResultContext } from "../../../environment/effects/infraredVision";
/* eslint-disable react-hooks/immutability -- Owned Three.js materials animate in the frame loop. */
import { Html } from "@react-three/drei";
import { House } from "lucide-react";
import { useFrame, useThree } from "@react-three/fiber";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { Group, InstancedMesh, MathUtils, Matrix4, Mesh, type MeshStandardMaterial } from "three";
import type { EnvironmentPlacement } from "../../../shared/environmentModel";
import { DEFAULT_HOUSE_ROOM, useHouseInterior } from "../../../state/houseInterior";
import HouseInteriorLights from "../../../environment/lighting/HouseInteriorLights";
import { HOUSE_MODELS, type HouseVariant } from "./houseModel";
import { getHouseInteriorModel } from "./houseInteriorModel";
import HouseFire from "./HouseFire";
import { animateSensorLed, createSensorLedMaterial, SENSOR_LED_GEOMETRY } from "../sensor/sensorModel";
import { tintGrassDecoration, tuneTerrainMaterial } from "../../../state/terrainTextureTuning";

export default function HouseInterior({ placement, variant, preview = false, forceInside = false, keepLightsMounted }: { placement: EnvironmentPlacement; variant: HouseVariant; preview?: boolean; forceInside?: boolean; keepLightsMounted?: boolean }) {
   const resultMode = useContext(InfraredResultContext);
   const [hovered, setHovered] = useState(false);
   const canvas = useThree(state => state.gl.domElement);
   // Match the viewport's 80-unit camera zoom baseline (100%).
   const isCompact = useRef(useThree(state => state.camera.zoom) < 80 * 0.7);
   const [compact, setCompact] = useState(isCompact.current);
   const expanded = resultMode ? hovered : !compact;
   // Keep the HTML portal stable while the canvas connects its pointer events.
   const portal = useMemo(() => ({ current: canvas.parentElement! }), [canvas]);
   const roomId = preview ? "lab-house-inside" : placement.id;
   const settings = useHouseInterior(state => state.rooms[roomId] ?? DEFAULT_HOUSE_ROOM);
   const update = useHouseInterior(state => state.update);
   const inside = forceInside || settings.inside;
   const progress = useRef(inside ? 1 : 0);
   const ledTime = useRef(0);
   const routerLed = useMemo(() => createSensorLedMaterial(), []);
   const routerLeds = useMemo(() => {
      const mesh = new InstancedMesh(SENSOR_LED_GEOMETRY, routerLed, 3);
      for (let index = 0; index < 3; index++) {
         const matrix = new Matrix4().makeScale(.014, .011, .008);
         matrix.setPosition(0.75 + index * .07, 1.14, -1.35);
         mesh.setMatrixAt(index, matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      return mesh;
   }, [routerLed]);
   useEffect(() => () => { routerLeds.dispose(); routerLed.dispose(); }, [routerLeds, routerLed]);
   const room = useRef<Group>(null), exterior = useRef<Mesh>(null);
   const source = HOUSE_MODELS[variant];
   const batches = useMemo(() => getHouseInteriorModel(), []);
   const materials = useMemo(() => {
      const copies = [...batches.map(batch => batch.material.clone()), source.material.clone()];
      copies.forEach(material => { material.userData.labPreview = true; tuneTerrainMaterial(material, "house"); });
      batches.forEach((batch, index) => {
         if (batch.geometry.name === "house-room-grass") tintGrassDecoration(copies[index], false);
         if (batch.geometry.name === "house-room-outdoorLeaf") tintGrassDecoration(copies[index], true, true);
      });
      // Coverage fading keeps the merged exterior depth-tested against its own hidden faces.
      const exteriorMaterial = copies[copies.length - 1];
      tintGrassDecoration(exteriorMaterial, true, true);
      exteriorMaterial.alphaHash = true;
      exteriorMaterial.transparent = false;
      exteriorMaterial.depthWrite = true;
      return copies;
   }, [batches, source]);
   const shell = materials[materials.length - 1];
   useEffect(() => () => materials.forEach(material => material.dispose()), [materials]);
   useFrame(({ camera }, delta) => {
      const nextCompact = camera.zoom < 80 * 0.7;
      if (nextCompact !== isCompact.current) {
         isCompact.current = nextCompact;
         setCompact(nextCompact);
      }
      ledTime.current += Math.min(delta, .05);
      animateSensorLed(routerLed, ledTime.current);
      // Linear travel plus smoothstep gives a reversible 1.15 s dissolve without camera jumps.
      progress.current = MathUtils.clamp(progress.current + (inside ? 1 : -1) * Math.min(delta, 0.1) / 1.15, 0, 1);
      const opacity = MathUtils.smoothstep(progress.current, 0, 1);
      const fade = (material: MeshStandardMaterial, value: number) => {
         const transparent = value < 1;
         if (material.transparent !== transparent) { material.transparent = transparent; material.needsUpdate = true; }
         material.opacity = value; material.depthWrite = !transparent;
      };
      for (let index = 0; index < materials.length - 1; index++) fade(materials[index], opacity * batches[index].material.opacity);
      if (room.current) { room.current.visible = opacity > 0; room.current.userData.opacity = opacity; }
      routerLed.opacity = opacity;
      const ledTransparent = opacity < 1;
      if (routerLed.transparent !== ledTransparent) { routerLed.transparent = ledTransparent; routerLed.needsUpdate = true; }
      routerLed.depthWrite = !ledTransparent;
      if (exterior.current) {
         (exterior.current.material as MeshStandardMaterial).opacity = 1 - opacity;
         exterior.current.visible = opacity < 1;
         exterior.current.castShadow = opacity < 0.5;
      }
   });
   return <group position={placement.position} rotation={[0, placement.rotationY ?? 0, 0]} scale={placement.scale ?? 1}>
      <mesh ref={exterior} geometry={source.geometry} material={shell} dispose={null} visible={!inside} castShadow receiveShadow />
      <group ref={room} rotation={[0, -Math.PI / 2, 0]} visible={inside} userData={{ opacity: inside ? 1 : 0 }}>
         {batches.map((batch, index) => <mesh key={batch.geometry.name} geometry={batch.geometry} material={materials[index]} dispose={null} castShadow receiveShadow />)}
         <group rotation={[0, Math.PI / 2, 0]}>
            <primitive object={routerLeds} name="router-status-leds" dispose={null} />
         </group>
         <HouseFire strength={settings.fire} reveal={room} />
         {!keepLightsMounted && <HouseInteriorLights settings={settings} reveal={room} />}
      </group>
      {keepLightsMounted && <group rotation={[0, -Math.PI / 2, 0]}>
         <HouseInteriorLights settings={settings} reveal={room} />
      </group>}
      {/* Screen-space HTML switches to a smaller icon-only control below 70% zoom. */}
      {!forceInside && <Html portal={portal} center transform={false} position={[0, 0.55, 1.95]} zIndexRange={[20, 10]}>
         <button type="button" aria-label={inside ? "Ocultar interior" : "Mostrar interior"} title={inside ? "Ocultar interior" : "Mostrar interior"} aria-pressed={inside}
            style={{ transform: "scale(0.91)", gap: expanded ? 8 : 0, transition: "width 300ms cubic-bezier(0.22, 1, 0.36, 1), height 300ms cubic-bezier(0.22, 1, 0.36, 1), gap 300ms ease, background-color 150ms ease" }}
            onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
            className={`flex items-center justify-center overflow-hidden whitespace-nowrap rounded-md border bg-slate-950/45 text-sm ${resultMode ? "border-slate-400/40 text-slate-400" : "border-primary/40 text-primary"} shadow-lg backdrop-blur-sm hover:bg-slate-950/65 focus-visible:outline-none focus-visible:ring-2 ${resultMode ? "focus-visible:ring-slate-400" : "focus-visible:ring-primary"} ${!expanded ? "h-8 w-8" : "h-10 w-[164px]"}`}
            onPointerDown={event => event.stopPropagation()} onWheel={event => event.stopPropagation()}
            onClick={event => { event.stopPropagation(); update(roomId, { inside: !inside }); }}>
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
