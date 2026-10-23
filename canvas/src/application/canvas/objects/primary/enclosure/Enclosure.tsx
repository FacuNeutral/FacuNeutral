import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import EnvironmentInstances from "../../../shared/EnvironmentInstances";
import type { EnvironmentModelProps, EnvironmentPlacement } from "../../../shared/environmentModel";
import { FanInstances, type FanPlacement, type FanSpeed } from "../fan/Fan";
import { ENCLOSURE_MODELS, WINDOW_GLASS_MODEL, enclosureModel, shelteredEnclosureModel, cutawayEnclosureModel, poseGate, type EnclosureVariant } from "./enclosureModel";
import { DEFAULT_HOUSE_ROOM, useHouseInterior } from "../../../state/houseInterior";

export interface EnclosureProps extends EnvironmentModelProps { variant?: EnclosureVariant; open?: boolean; fanSpeed?: FanSpeed }
export function EnclosureInstances({ variant = "fence", placements, open = false, sheltered = false, cutaway = false, corralRooms, castShadow = true, receiveShadow = true }: {
   variant?: EnclosureVariant; placements: FanPlacement[]; open?: boolean; sheltered?: boolean; cutaway?: boolean; corralRooms?: ReadonlyMap<string, string>; castShadow?: boolean; receiveShadow?: boolean;
}) {
   const rooms = useHouseInterior(state => state.rooms);
   if (!placements.length) return null;
   if (variant === "gate" || variant === "double-gate" || variant === "metal-gate") {
      return <AnimatedGateInstances key={variant} variant={variant} placements={placements} open={open} sheltered={sheltered} castShadow={castShadow} receiveShadow={receiveShadow} />;
   }
   const canCut = sheltered && (variant === "fence" || variant === "fence-corner");
   const reduced = (id: string) => canCut && (cutaway || (corralRooms?.has(id) && (rooms[corralRooms.get(id)!] ?? DEFAULT_HOUSE_ROOM).inside));
   return <>
      <EnvironmentInstances model={sheltered ? shelteredEnclosureModel(variant) : enclosureModel(variant, open)} placements={placements.filter(p => !reduced(p.id))} castShadow={castShadow} receiveShadow={receiveShadow} />
      {canCut && <EnvironmentInstances model={cutawayEnclosureModel(variant)} placements={placements.filter(p => reduced(p.id))} castShadow={castShadow} receiveShadow={receiveShadow} />}
      {variant === "wall-window" && <EnvironmentInstances model={WINDOW_GLASS_MODEL} placements={placements} castShadow={false} receiveShadow={false} />}
      {variant === "wall-fan" && <FanInstances placements={placements} mounted />}
   </>;
}

/** Each gate batch owns its animated geometry, while all its instances share the pose. */
function AnimatedGateInstances({ variant, placements, open, sheltered, castShadow, receiveShadow }: {
   variant: "gate" | "double-gate" | "metal-gate"; placements: EnvironmentPlacement[]; open: boolean; sheltered: boolean; castShadow: boolean; receiveShadow: boolean;
}) {
   const closed = sheltered ? shelteredEnclosureModel(variant) : ENCLOSURE_MODELS[variant];
   const geometry = useMemo(() => closed.geometry.clone(), [closed]);
   const progress = useRef(open ? 1 : 0);
   const target = open ? 1 : 0;
   useLayoutEffect(() => {
      const value = progress.current;
      poseGate(geometry, closed.geometry, variant, value * value * (3 - 2 * value));
   }, [geometry, closed, variant]);
   useEffect(() => () => geometry.dispose(), [geometry]);
   useFrame((state, delta) => {
      if (progress.current === target) return;
      const step = delta / 0.65;
      progress.current = target === 1 ? Math.min(1, progress.current + step) : Math.max(0, progress.current - step);
      const value = progress.current;
      poseGate(geometry, closed.geometry, variant, value * value * (3 - 2 * value));
      state.invalidate();
   });
   return <EnvironmentInstances model={{ ...closed, geometry }} placements={placements} castShadow={castShadow} receiveShadow={receiveShadow} />;
}

export default function Enclosure({ id = "enclosure", variant = "fence", open = false, ...props }: EnclosureProps) {
   return <EnclosureInstances variant={variant} open={open} placements={[{ id, ...props }]} />;
}
