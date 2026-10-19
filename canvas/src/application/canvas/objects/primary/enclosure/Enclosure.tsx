import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import EnvironmentInstances from "../../../shared/EnvironmentInstances";
import type { EnvironmentModelProps, EnvironmentPlacement } from "../../../shared/environmentModel";
import { FanInstances, type FanPlacement, type FanSpeed } from "../fan/Fan";
import { ENCLOSURE_MODELS, WINDOW_GLASS_MODEL, enclosureModel, poseGate, type EnclosureVariant } from "./enclosureModel";

export interface EnclosureProps extends EnvironmentModelProps { variant?: EnclosureVariant; open?: boolean; fanSpeed?: FanSpeed }
export function EnclosureInstances({ variant = "fence", placements, open = false, castShadow = true, receiveShadow = true }: {
   variant?: EnclosureVariant; placements: FanPlacement[]; open?: boolean; castShadow?: boolean; receiveShadow?: boolean;
}) {
   if (variant === "gate" || variant === "double-gate" || variant === "metal-gate") {
      return <AnimatedGateInstances key={variant} variant={variant} placements={placements} open={open} castShadow={castShadow} receiveShadow={receiveShadow} />;
   }
   return <>
      <EnvironmentInstances model={enclosureModel(variant, open)} placements={placements} castShadow={castShadow} receiveShadow={receiveShadow} />
      {variant === "wall-window" && <EnvironmentInstances model={WINDOW_GLASS_MODEL} placements={placements} castShadow={false} receiveShadow={false} />}
      {variant === "wall-fan" && <FanInstances placements={placements} mounted />}
   </>;
}

/** Each gate batch owns its animated geometry, while all its instances share the pose. */
function AnimatedGateInstances({ variant, placements, open, castShadow, receiveShadow }: {
   variant: "gate" | "double-gate" | "metal-gate"; placements: EnvironmentPlacement[]; open: boolean; castShadow: boolean; receiveShadow: boolean;
}) {
   const closed = ENCLOSURE_MODELS[variant];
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
   return <EnvironmentInstances model={{ ...enclosureModel(variant, open), geometry }} placements={placements} castShadow={castShadow} receiveShadow={receiveShadow} />;
}

export default function Enclosure({ id = "enclosure", variant = "fence", open = false, ...props }: EnclosureProps) {
   return <EnclosureInstances variant={variant} open={open} placements={[{ id, ...props }]} />;
}
