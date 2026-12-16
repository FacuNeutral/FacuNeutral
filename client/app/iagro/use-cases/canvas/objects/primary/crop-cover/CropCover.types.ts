/** `rolled` and `covered` are the two resting states; `roll` and `cover` play the transition between them. */
export type CropCoverAnimation = "rolled" | "covered" | "roll" | "cover";

export interface CropCoverProps {
   variant?: CropCoverVariant;
   id?: string;
   position?: [number, number, number];
   scale?: number;
   rotationY?: number;
   animation?: CropCoverAnimation;
   /** Roller height above the rails in meters; defaults to the variant layout. */
   rollerLift?: number;
   /** Free-edge height above the rails in meters; defaults to 40% of the roller height. */
   edgeLift?: number;
   onSelect?: (id: string) => void;
   /** Weather override: true closes the sheet, false rolls it up, without replaying the transition. */
   sheltering?: boolean;
}

export type CropCoverVariant = "bed" | "garden";

export interface CropCoverLayout {
   length: number;
   /** Sheet depth across the bed, from the roller to the tied edge. */
   width: number;
   /** Height of the rails the sheet rests on. */
   railHeight: number;
   /** Extra height of the roller above the rails; the free edge rests on the far rail, so the sheet slopes down. */
   lift: number;
   /** Draws the demo raised bed with soil and plants; the garden variant relies on the fence already in the scene. */
   frame: boolean;
}

/**
 * The garden strip is enclosed by fence posts 0.24 apart from the lattice lines (12 x 3 center to center), so the clear
 * opening between post faces is 11.76 x 2.76. The sheet runs 3 m, from the middle of one rail to the middle of the other,
 * so both ends rest on the wood. Rails top out at 0.97.
 */
export const CROP_COVER_LAYOUTS: Record<CropCoverVariant, CropCoverLayout> = {
   bed: { length: 3, width: 1.2, railHeight: 0.4, lift: 0.14, frame: true },
   garden: { length: 11.76, width: 3, railHeight: 0.97, lift: 0.3, frame: false },
};

export const MAX_COVER_LIFT = 1.5;
/** Free edge rests on the rail it reaches; the hem is about 0.03 thick. */
export const FREE_EDGE_REST = 0.03;

export function resolveCoverLifts(variant: CropCoverVariant, rollerLift?: number, edgeLift?: number) {
   const clamp = (v: number) => Math.min(MAX_COVER_LIFT, Math.max(0, v));
   const lift = clamp(rollerLift ?? CROP_COVER_LAYOUTS[variant].lift);
   return { lift, edge: clamp(edgeLift ?? FREE_EDGE_REST) };
}

export const CROP_COVER_TRANSITION_SECONDS = 3;

export function cropCoverDimensions(variant: CropCoverVariant) {
   const { length, width, railHeight, lift } = CROP_COVER_LAYOUTS[variant];
   return { scale: 1, height: railHeight + lift + 0.3, width: length + 0.2, depth: width + 0.3, groundOffset: 0 };
}

export const ROLLER_CORE_RADIUS = 0.055;
export const ROLLER_FULL_RADIUS = 0.13;

/** Roll radius for a sheet with `wound` (0-1) of its length on the roller; the wound area grows with the radius squared. */
export function rollRadius(wound: number) {
   const w = Math.min(1, Math.max(0, wound));
   return Math.sqrt(ROLLER_CORE_RADIUS ** 2 + (ROLLER_FULL_RADIUS ** 2 - ROLLER_CORE_RADIUS ** 2) * w);
}

/** Target covered fraction (1 = fully covering). */
export function coverTarget(animation: CropCoverAnimation) {
   return animation === "covered" || animation === "cover" ? 1 : 0;
}

/** Transitions replay from the opposite end; resting states start at their own pose. */
export function coverStart(animation: CropCoverAnimation) {
   return animation === "cover" ? 0 : animation === "roll" ? 1 : coverTarget(animation);
}

export function stepCover(progress: number, target: number, delta: number) {
   const step = delta / CROP_COVER_TRANSITION_SECONDS;
   return progress < target ? Math.min(target, progress + step) : Math.max(target, progress - step);
}

/**
 * Sheet profile in the (z, y) plane for `covered` in 0-1. The sheet starts at the roller core (t = 0), winds around
 * the roller for the rolled fraction and leaves tangentially across the bed toward the far rail.
 */
export function sheetProfile(covered: number, samples: number, width: number, railHeight: number, lift = 0, edgeLift = lift * 0.4) {
   const wound = 1 - Math.min(1, Math.max(0, covered));
   const radius = rollRadius(wound);
   const centerZ = width / 2, centerY = railHeight + lift + radius;
   const windLength = wound * width;
   const topY = centerY + radius, farY = railHeight + 0.01 + edgeLift;
   const points: [number, number][] = [];
   for (let i = 0; i < samples; i++) {
      const t = (i / (samples - 1)) * width;
      if (t < windLength) {
         // Arc length back from the tangent point; inner layers have smaller radii.
         const b = windLength - t;
         const layer = radius - (radius - ROLLER_CORE_RADIUS) * (b / Math.max(windLength, 1e-6));
         const angle = b / ((radius + layer) / 2);
         points.push([centerZ + layer * Math.sin(angle), centerY + layer * Math.cos(angle)]);
      } else {
         const a = t - windLength;
         points.push([centerZ - a, topY - (topY - farY) * Math.min(1, a / width)]);
      }
   }
   return { points, radius, centerZ, centerY, end: points[points.length - 1] };
}
