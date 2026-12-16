//* @type Types
//* @context Canvas
//* @utility Typed props for the Farmer entity.

import type { TabletScreen } from "../../../shared/dashboardTexture";

export type FarmerVec3 = [x: number, y: number, z: number];

export type FarmerAnimation = "idle" | "walk" | "relax" | "herding" | "wave" | "carry" | "carry-walk" | "hold-chicken" | "hold-chicken-walk" | "pour-corn" | "press-water" | "tablet" | "tablet-standing" | "tablet-walk" | "computer";
export const SUPPLY_WALK_RATE = 1.25 * .9;
export const HERDING_WALK_RATE = 0.5;
export const SACK_FADE_SECONDS = .85;
export const PRESS_HOLD_SECONDS = 4;
export const PRESS_TRANSITION_SECONDS = .38;

export interface FarmerProps {
   /** Per-instance finish overrides. */
   surface?: import("../../../shared/surface").Surface;
   /** Stable ID, sent back through `onSelect`. */
   id?: string;
   /** World position of the ground-level pivot (between the feet). */
   position?: FarmerVec3;
   /** Yaw in radians. At 0 the farmer faces +X. */
   rotationY?: number;
   /** Uniform scale. At 1 the farmer is ~2.3 world units tall. */
   scale?: number;
   /** Environmental tint for the light emitted by the tablet. */
   tabletLightColor?: string;
   tabletScreenId?: TabletScreen;
   /** Keep the story's point-light shader layout stable between poses. */
   keepTabletLightMounted?: boolean;
   /** Animation clip to loop. */
   animation?: FarmerAnimation;
   /** A new stage starts directly in its authored pose. */
   poseCycle?: number;
   walkRate?: number;
   herdingWalkRate?: number;
   interactionTime?: () => number | undefined;
   herdingSeconds?: number;
   onSelect?: (id: string) => void;
}

