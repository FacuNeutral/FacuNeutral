//* @type Types
//* @context Canvas
//* @utility Typed props for the Farmer entity.

export type FarmerVec3 = [x: number, y: number, z: number];

export type FarmerAnimation = "idle" | "walk" | "relax" | "herding" | "wave";
export const HERDING_WALK_RATE = 0.5;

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
   /** Animation clip to loop. */
   animation?: FarmerAnimation;
   herdingSeconds?: number;
   onSelect?: (id: string) => void;
}

