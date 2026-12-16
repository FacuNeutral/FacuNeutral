import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Group, MathUtils } from "three";
import EnvironmentInstances from "../../../shared/EnvironmentInstances";
import type { EnvironmentModelProps, EnvironmentPlacement } from "../../../shared/environmentModel";
import { FanInstances, type FanPlacement, type FanSpeed } from "../fan/Fan";
import { STEEL_GRAY } from "../primaryGeometry";
import { CORRAL_FAN_CENTER, ENCLOSURE_MODELS, CORRAL_WINDOW_SASH, CORRAL_WINDOW_SCREEN, CORRAL_WINDOW_GLASS, CORRAL_WINDOW_PANE, WINDOW_GLASS_MODEL, WINDOW_MOTOR_CABLE, enclosureModel, shelteredEnclosureModel, cutawayEnclosureModel, poseGate, type EnclosureVariant } from "./enclosureModel";
import { DEFAULT_HOUSE_ROOM, useHouseInterior } from "../../../state/houseInterior";

export interface EnclosureProps extends EnvironmentModelProps { variant?: EnclosureVariant; open?: boolean; fanSpeed?: FanSpeed }
export function EnclosureInstances({ variant = "fence", placements, open = false, sheltered = false, cutaway = false, corralRooms, corralWindows, corralWindowSides, poweredWindows, windowPositions, onWindowChange, gatePose, raining = false, castShadow = true, receiveShadow = true }: {
   gatePose?: (id: string) => number | undefined; variant?: EnclosureVariant; placements: FanPlacement[]; open?: boolean; sheltered?: boolean; cutaway?: boolean; corralRooms?: ReadonlyMap<string, string>; corralWindows?: ReadonlySet<string>; corralWindowSides?: ReadonlyMap<string, number>; raining?: boolean; castShadow?: boolean; receiveShadow?: boolean;
   windowPositions?: Readonly<Partial<Record<string, boolean>>>;
   poweredWindows?: ReadonlySet<string>;
   onWindowChange?: (id: string, open: boolean) => void;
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
         {windowBays.map(p => <CorralSlidingWindow key={p.id} placement={p} outside={corralWindowSides?.get(p.id) ?? -1} raining={raining}
            powered={poweredWindows?.has(p.id)} openOverride={windowPositions?.[p.id]} onOpenChange={onWindowChange && corralWindows?.has(p.id) ? open => onWindowChange(p.id, open) : undefined} />)}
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

const MOTOR_PIVOT = [.90, 2.42, .235] as const;
const SASH_LINK = [-.11, 2.15, .235] as const;
const MOTOR_LENGTH = .42;
const sashPosition = (progress: number) => -.525 + progress * 1.05;

/** The exterior screen stays fixed while one half-width glass sash slides behind the other. */
function CorralSlidingWindow({ placement, raining, outside, powered, openOverride, onOpenChange }: {
   placement: EnvironmentPlacement; raining: boolean; outside: number; powered?: boolean; openOverride?: boolean; onOpenChange?: (open: boolean) => void;
}) {
   const [openLocally, setOpenLocally] = useState(true);
   const open = openOverride ?? (!raining && openLocally);
   const moving = useRef<Group>(null);
   const motor = useRef<Group>(null);
   const rod = useRef<Group>(null);
   const progress = useRef(open ? 1 : 0);
   useFrame(({ invalidate }, delta) => {
      const target = open ? 1 : 0;
      const next = MathUtils.damp(progress.current, target, 5, Math.min(delta, .1));
      progress.current = Math.abs(next - target) < .0001 ? target : next;
      const x = sashPosition(progress.current);
      if (moving.current) moving.current.position.x = x;
      if (motor.current && rod.current) {
         const dx = x + SASH_LINK[0] - MOTOR_PIVOT[0];
         const dy = SASH_LINK[1] - MOTOR_PIVOT[1];
         motor.current.rotation.z = Math.atan2(dy, dx);
         rod.current.scale.x = Math.hypot(dx, dy) - MOTOR_LENGTH;
      }
      if (progress.current !== target) invalidate();
   });
   return <group name="corral-sliding-glass-window" position={placement.position} rotation={[0, placement.rotationY ?? 0, 0]} scale={placement.scale ?? 1}
      onClick={event => {
         event.stopPropagation();
         if (onOpenChange) onOpenChange(!open);
         else if (!raining) setOpenLocally(value => !value);
      }}>
      <group scale={[1, 1, -outside]}>
         <mesh position={[0, .75, -.16]} geometry={CORRAL_WINDOW_SCREEN.geometry} material={CORRAL_WINDOW_SCREEN.material} dispose={null} />
         <group position={[.525, .75, .035]}>
            <mesh geometry={CORRAL_WINDOW_SASH.geometry} material={CORRAL_WINDOW_SASH.material} dispose={null} castShadow />
            <mesh position={[0, .70, 0]} geometry={CORRAL_WINDOW_PANE} material={CORRAL_WINDOW_GLASS} dispose={null} />
         </group>
         <group ref={moving} position={[-.525, .75, .11]}>
            <mesh geometry={CORRAL_WINDOW_SASH.geometry} material={CORRAL_WINDOW_SASH.material} dispose={null} castShadow />
            <mesh position={[0, .70, 0]} geometry={CORRAL_WINDOW_PANE} material={CORRAL_WINDOW_GLASS} dispose={null} />
            {powered && <mesh position={[SASH_LINK[0], SASH_LINK[1] - .75, .074]} castShadow>
               <boxGeometry args={[.14, .085, .16]} />
               <meshStandardMaterial color="#414b50" metalness={.45} roughness={.5} />
            </mesh>}
         </group>
         {powered && <group name="window-actuator">
            <mesh position={[MOTOR_PIVOT[0], MOTOR_PIVOT[1], .15]} castShadow>
               <boxGeometry args={[.24, .24, .18]} />
               <meshStandardMaterial color="#30383b" roughness={.65} />
            </mesh>
            <mesh position={WINDOW_MOTOR_CABLE}>
               <boxGeometry args={[.08, .07, .08]} />
               <meshStandardMaterial color="#151617" roughness={.8} />
            </mesh>
            <group ref={motor} position={MOTOR_PIVOT}>
               <mesh position={[MOTOR_LENGTH / 2, 0, 0]} castShadow>
                  <boxGeometry args={[MOTOR_LENGTH, .13, .12]} />
                  <meshStandardMaterial color="#4d595d" metalness={.35} roughness={.48} />
               </mesh>
               <group ref={rod} position={[MOTOR_LENGTH, 0, 0]}>
                  <mesh position={[.5, 0, 0]} castShadow>
                     <boxGeometry args={[1, .048, .048]} />
                     <meshStandardMaterial color={STEEL_GRAY} metalness={.52} roughness={.4} />
                  </mesh>
               </group>
            </group>
         </group>}
      </group>
   </group>;
}
