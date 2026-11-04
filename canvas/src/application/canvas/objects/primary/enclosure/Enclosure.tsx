import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Group, MathUtils } from "three";
import EnvironmentInstances from "../../../shared/EnvironmentInstances";
import type { EnvironmentModelProps, EnvironmentPlacement } from "../../../shared/environmentModel";
import { FanInstances, type FanPlacement, type FanSpeed } from "../fan/Fan";
import { CORRAL_FAN_CENTER, ENCLOSURE_MODELS, CORRAL_WINDOW_SASH, CORRAL_WINDOW_SCREEN, CORRAL_WINDOW_GLASS, CORRAL_WINDOW_PANE, WINDOW_GLASS_MODEL, enclosureModel, shelteredEnclosureModel, cutawayEnclosureModel, poseGate, type EnclosureVariant } from "./enclosureModel";
import { DEFAULT_HOUSE_ROOM, useHouseInterior } from "../../../state/houseInterior";

export interface EnclosureProps extends EnvironmentModelProps { variant?: EnclosureVariant; open?: boolean; fanSpeed?: FanSpeed }
export function EnclosureInstances({ variant = "fence", placements, open = false, sheltered = false, cutaway = false, corralRooms, corralWindows, corralWindowSides, gatePose, raining = false, castShadow = true, receiveShadow = true }: {
   gatePose?: (id: string) => number | undefined; variant?: EnclosureVariant; placements: FanPlacement[]; open?: boolean; sheltered?: boolean; cutaway?: boolean; corralRooms?: ReadonlyMap<string, string>; corralWindows?: ReadonlySet<string>; corralWindowSides?: ReadonlyMap<string, number>; raining?: boolean; castShadow?: boolean; receiveShadow?: boolean;
}) {
   const rooms = useHouseInterior(state => state.rooms);
   if (!placements.length) return null;
   if (variant === "gate" || variant === "double-gate" || variant === "metal-gate") {
      return <>{placements.map(p => <AnimatedGateInstances key={p.id} variant={variant} placements={[p]} open={open} pose={gatePose ? () => gatePose(p.id) : undefined} sheltered={sheltered} castShadow={castShadow} receiveShadow={receiveShadow} />)}</>;
   }
   const canCut = sheltered && (variant === "fence" || variant === "fence-corner");
   const reduced = (id: string) => canCut && (cutaway || (corralRooms?.has(id) && (rooms[corralRooms.get(id)!] ?? DEFAULT_HOUSE_ROOM).inside));
   const windowBays = sheltered ? placements.filter(p => (variant === "wall-window" || corralWindows?.has(p.id)) && !reduced(p.id)) : [];
   const solidBays = placements.filter(p => !reduced(p.id) && !windowBays.includes(p));
   return <>
      {windowBays.length > 0 && <>
         <EnvironmentInstances model={shelteredEnclosureModel("wall-window")} placements={windowBays} castShadow={castShadow} receiveShadow={receiveShadow} />
         {windowBays.map(p => <CorralSlidingWindow key={p.id} placement={p} outside={corralWindowSides?.get(p.id) ?? -1} raining={raining} />)}
      </>}
      <EnvironmentInstances model={sheltered ? shelteredEnclosureModel(variant) : enclosureModel(variant, open)} placements={solidBays} castShadow={castShadow} receiveShadow={receiveShadow} />
      {canCut && <EnvironmentInstances model={cutawayEnclosureModel(variant)} placements={placements.filter(p => reduced(p.id))} castShadow={castShadow} receiveShadow={receiveShadow} />}
      {variant === "wall-window" && !sheltered && <EnvironmentInstances model={WINDOW_GLASS_MODEL} placements={placements} castShadow={false} receiveShadow={false} />}
      {variant === "wall-fan" && <FanInstances placements={sheltered ? placements.map(p => ({ ...p, position: [p.position?.[0] ?? 0, (p.position?.[1] ?? 0) + (CORRAL_FAN_CENTER - .9) * (p.scale ?? 1), p.position?.[2] ?? 0] as [number, number, number] })) : placements} mounted />}
   </>;
}

/** Each gate batch owns its animated geometry, while all its instances share the pose. */
function AnimatedGateInstances({ variant, placements, open, pose, sheltered, castShadow, receiveShadow }: {
   variant: "gate" | "double-gate" | "metal-gate"; placements: EnvironmentPlacement[]; pose?: () => number | undefined; open: boolean; sheltered: boolean; castShadow: boolean; receiveShadow: boolean;
}) {
   const closed = sheltered ? shelteredEnclosureModel(variant) : ENCLOSURE_MODELS[variant];
   const geometry = useMemo(() => closed.geometry.clone(), [closed]);
   const progress = useRef(pose ? 0 : open ? 1 : 0);

   useLayoutEffect(() => {
      const value = progress.current;
      poseGate(geometry, closed.geometry, variant, value * value * (3 - 2 * value));
   }, [geometry, closed, variant]);
   useEffect(() => () => geometry.dispose(), [geometry]);
   useFrame((state, delta) => {
      const target = pose?.() ?? (open ? 1 : 0);
      if (progress.current === target) return;
      const step = delta / 0.65;
      progress.current = pose ? target : target === 1 ? Math.min(1, progress.current + step) : Math.max(0, progress.current - step);
      const value = progress.current;
      poseGate(geometry, closed.geometry, variant, value * value * (3 - 2 * value));
      state.invalidate();
   });
   return <EnvironmentInstances model={{ ...closed, geometry }} placements={placements} castShadow={castShadow} receiveShadow={receiveShadow} />;
}

export default function Enclosure({ id = "enclosure", variant = "fence", open = false, ...props }: EnclosureProps) {
   return <EnclosureInstances variant={variant} open={open} placements={[{ id, ...props }]} />;
}

/** The exterior screen stays fixed while one half-width glass sash slides behind the other. */
function CorralSlidingWindow({ placement, raining, outside }: { placement: EnvironmentPlacement; raining: boolean; outside: number }) {
   const [open, setOpen] = useState(true);
   const moving = useRef<Group>(null);
   const progress = useRef(raining ? 0 : 1);
   useFrame((_, delta) => {
      progress.current = MathUtils.damp(progress.current, raining || !open ? 0 : 1, 5, Math.min(delta, .1));
      if (moving.current) moving.current.position.x = -.525 + progress.current * 1.05;
   });
   return <group name="corral-sliding-glass-window" position={placement.position} rotation={[0, placement.rotationY ?? 0, 0]} scale={placement.scale ?? 1}
      onClick={event => { event.stopPropagation(); if (!raining) setOpen(value => !value); }}>
      <group scale={[1, 1, -outside]}>
         <mesh position={[0, .75, -.16]} geometry={CORRAL_WINDOW_SCREEN.geometry} material={CORRAL_WINDOW_SCREEN.material} dispose={null} />
         <group position={[.525, .75, .035]}>
            <mesh geometry={CORRAL_WINDOW_SASH.geometry} material={CORRAL_WINDOW_SASH.material} dispose={null} castShadow />
            <mesh position={[0, .70, 0]} geometry={CORRAL_WINDOW_PANE} material={CORRAL_WINDOW_GLASS} dispose={null} />
         </group>
         <group ref={moving} position={[-.525, .75, .11]}>
            <mesh geometry={CORRAL_WINDOW_SASH.geometry} material={CORRAL_WINDOW_SASH.material} dispose={null} castShadow />
            <mesh position={[0, .70, 0]} geometry={CORRAL_WINDOW_PANE} material={CORRAL_WINDOW_GLASS} dispose={null} />
         </group>
      </group>
   </group>;
}
