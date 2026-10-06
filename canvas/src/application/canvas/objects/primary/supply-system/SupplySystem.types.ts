import type { EnvironmentModelProps } from "../../../shared/environmentModel";

export type SupplyVariant = "water" | "corn";
export type SupplyAnimation = "manual" | "fill" | "drain" | "cycle";

/** Reference screenshot uses 35% scale; reservoir grows by 50%, outlet keeps that gauge. */
export const SUPPLY_REFERENCE_SCALE = 0.35;
export const SUPPLY_TANK_SCALE = SUPPLY_REFERENCE_SCALE * 1.5;
export const SUPPLY_CONTAINER_SCALE: [number, number, number] = [0.56, SUPPLY_REFERENCE_SCALE, 0.45];
export const SUPPLY_CONTAINER_EXTENSION = 2.8;
const containerShift = SUPPLY_CONTAINER_EXTENSION * SUPPLY_CONTAINER_SCALE[0] / 4;
export const SUPPLY_TANK_X = -0.87 - containerShift;
export const SUPPLY_CONTAINER_X = 0.44 + containerShift;
export const SUPPLY_PIPE_RADIUS = 0.085 * SUPPLY_REFERENCE_SCALE;
export const SUPPLY_WORLD_DIMENSIONS = { scale: 1, height: 4.01 * SUPPLY_TANK_SCALE,
   width: 2.55 + SUPPLY_CONTAINER_EXTENSION * SUPPLY_CONTAINER_SCALE[0], depth: 1.52 * SUPPLY_TANK_SCALE, groundOffset: 0 };

export interface SupplyContentState {
   variant?: SupplyVariant;
   level?: number;
   animation?: SupplyAnimation;
}

export interface SupplySystemProps extends EnvironmentModelProps {
   variant?: SupplyVariant;
   tankLevel?: number;
   containerLevel?: number;
   animation?: SupplyAnimation;
}

export function clampSupplyLevel(value = 0.7) {
   return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0.7;
}

export const SUPPLY_FILL_SECONDS = 3;
export const SUPPLY_DRAIN_SECONDS = 6;
export const SUPPLY_CYCLE_SECONDS = SUPPLY_FILL_SECONDS + SUPPLY_DRAIN_SECONDS;

/** Filling is twice as fast as draining, including the rising half of the cycle. */
export function animatedSupplyLevel(initial: number, animation: SupplyAnimation, seconds: number) {
   const level = clampSupplyLevel(initial);
   const time = Math.max(0, seconds);
   if (animation === "fill") return Math.min(1, level + time / SUPPLY_FILL_SECONDS);
   if (animation === "drain") return Math.max(0, level - time / SUPPLY_DRAIN_SECONDS);
   if (animation === "cycle") {
      const phase = (time + level * SUPPLY_FILL_SECONDS) % SUPPLY_CYCLE_SECONDS;
      return phase <= SUPPLY_FILL_SECONDS ? phase / SUPPLY_FILL_SECONDS : 1 - (phase - SUPPLY_FILL_SECONDS) / SUPPLY_DRAIN_SECONDS;
   }
   return level;
}
