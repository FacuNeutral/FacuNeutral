import { createContext, useContext, useMemo } from "react";
import type { Vector3 } from "three";
import type { EntityProfile } from "../../data/stageSchema";
import type { CollisionWorld } from "./collisions";
import type { BirdState } from "./flock";
import type { RoutineState } from "./routines";
import { PRESS_HOLD_SECONDS, PRESS_TRANSITION_SECONDS } from "../../objects/entities/farmer/Farmer.types";

export interface SimulationState {
   world?: CollisionWorld; birds: BirdState[]; profiles: Map<string, EntityProfile>;
   routine: RoutineState; cycle: number; actorCycle: number;
   farmerFocus?: Vector3;
}
export const SimulationContext = createContext<SimulationState | null>(null);

export function useSimulationSupplyLevel() {
   const simulation = useContext(SimulationContext);
   return (id: string) => {
      const supplies = simulation?.routine.supplies;
      if (supplies?.cornId === id) return supplies.cornLevel;
      if (supplies?.waterId === id) return supplies.waterLevel;
   };
}

export function useSimulationWaterValve() {
   const simulation = useContext(SimulationContext);
   return (id: string) => {
      const supplies = simulation?.routine.supplies;
      if (supplies?.waterId !== id || supplies.phase !== "refill" || supplies.supply !== "water") return 0;
      const t = supplies.elapsed;
      return Math.max(0, Math.min(1, (t - PRESS_TRANSITION_SECONDS) / .12, (PRESS_HOLD_SECONDS + 2 * PRESS_TRANSITION_SECONDS - t) / PRESS_TRANSITION_SECONDS));
   };
}

/** Stable callbacks keep gate geometry mounted while the simulation changes its opening. */
export function useSimulationGatePose() {
   const simulation = useContext(SimulationContext);
   return useMemo(() => simulation ? (id: string) => simulation.routine.gates.get(id)?.progress : undefined, [simulation]);
}
