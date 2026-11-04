//* @type Types
//* @context Canvas
//* @utility Typed props for the Chicken entity.

export type ChickenVec3 = [x: number, y: number, z: number];

export type ChickenAnimation = "idle" | "walk" | "peck" | "sleep" | "flap" | "crow";

/** Original cream white, chestnut with blonde/white feathers, or charcoal black. */
export type ChickenVariant = "brown" | "white" | "black";

export interface ChickenProps {
   /** Optional scene-owned pose clock and non-displacing pointer reaction. */
   motion?: import("../../../shared/birdAnimation").BirdMotion;
   /** Current animation state. Defaults to `idle`. */
   animation?: ChickenAnimation;
   /** Plumage palette. Defaults to the original `white`. */
   variant?: ChickenVariant;
   /** Stable ID, sent back through `onSelect`. */
   id?: string;
   /** World position of the ground-level pivot (between the feet). */
   position?: ChickenVec3;
   /** Yaw in radians. At 0 the chicken faces +X. */
   rotationY?: number;
   /** Uniform scale. At 1 the chicken is ~1.2 world units tall; the default is 0.45 so a hen is realistic next to the farmer (~2.3 units). */
   scale?: number;
   onSelect?: (id: string) => void;
}
