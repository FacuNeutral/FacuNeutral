import { createContext, useContext, useMemo } from "react";
import type { EntityProfile } from "../../data/stageSchema";
import type { CollisionWorld } from "./collisions";
import type { BirdState } from "./flock";
import type { RoutineState } from "./routines";

export interface SimulationState {
   world?: CollisionWorld; birds: BirdState[]; profiles: Map<string, EntityProfile>;
   routine: RoutineState; cycle: number;
}
export const SimulationContext = createContext<SimulationState | null>(null);

/** Stable callbacks keep gate geometry mounted while the simulation changes its opening. */
export function useSimulationGatePose() {
   const simulation = useContext(SimulationContext);
   return useMemo(() => simulation ? (id: string) => simulation.routine.gates.get(id)?.progress : undefined, [simulation]);
}
