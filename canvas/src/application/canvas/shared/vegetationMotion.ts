export type VegetationAnimation = "static" | "strong-wind";

export const STATIC_WIND_STRENGTH = 0.32;
export const MIN_WIND_INTENSITY = 1;
export const MAX_WIND_INTENSITY = 4;

export function windIntensity(value = MAX_WIND_INTENSITY): number {
   return Number.isFinite(value) ? Math.min(MAX_WIND_INTENSITY, Math.max(MIN_WIND_INTENSITY, value)) : MAX_WIND_INTENSITY;
}

export function vegetationStrength(animation?: VegetationAnimation, intensity?: number): number {
   return STATIC_WIND_STRENGTH * (animation === "strong-wind" ? windIntensity(intensity) : 1);
}

export interface VegetationMotionProps {
   /** The baseline breeze by default. */
   animation?: VegetationAnimation;
   /** Wind amplitude multiplier, from 1 to 4; only used by the wind animation. */
   windIntensity?: number;
}

export function isVegetation(object: string): boolean {
   return object === "round-leaf" || object === "long-leaf" || object === "flowers" || object === "tree";
}

export function vegetationAnimation(animation: string): VegetationAnimation {
   return animation === "strong-wind" || animation === "Strong Gusts" ? "strong-wind" : "static";
}
