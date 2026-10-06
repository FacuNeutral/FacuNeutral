//* @type Types
//* @context Canvas
//* @utility Typed props for the Farmer entity.

export type FarmerVec3 = [x: number, y: number, z: number];

export type FarmerAnimation = "wait" | "walk" | "run" | "shoo" | "build" | "long-jump" | "jump";

/** Always-on extras layered over any main animation; each one can be disabled. */
export type FarmerSecondaryAnimation = "blink" | "mouth";

export const FARMER_SECONDARY_ANIMATIONS: readonly FarmerSecondaryAnimation[] = ["blink", "mouth"];

export interface FarmerProps {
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
   /** Secondary animations to keep running. Defaults to all of them. */
   secondary?: readonly FarmerSecondaryAnimation[];
   onSelect?: (id: string) => void;
}

