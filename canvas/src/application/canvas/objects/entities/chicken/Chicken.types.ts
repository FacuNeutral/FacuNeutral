//* @type Types
//* @context Canvas
//* @utility Typed props for the Chicken entity.

export type ChickenVec3 = [x: number, y: number, z: number];

export type ChickenAnimation = "idle" | "walk" | "peck" | "sleep" | "flap";

export interface ChickenProps {
   /** Current animation state. Defaults to `idle`. */
   animation?: ChickenAnimation;
   /** Stable ID, sent back through `onSelect`. */
   id?: string;
   /** World position of the ground-level pivot (between the feet). */
   position?: ChickenVec3;
   /** Yaw in radians. At 0 the chicken faces +X. */
   rotationY?: number;
   /** Uniform scale. At 1 the chicken is ~1.2 world units tall. */
   scale?: number;
   onSelect?: (id: string) => void;
}
