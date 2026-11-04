import { useMemo } from "react";
import type { ControlId, ControlProfile } from "../data/scenarioControls";
import { stageControls } from "../data/stageSchema";
import { useStages } from "./stagesStore";

/** React subscribes to event boundaries, never animation frames. */
export function useStageRuntime(base: ControlProfile, scenario: ControlId) {
   const database = useStages(s => s.database), active = useStages(s => s.active), profiles = useStages(s => s.profiles);
   const boundary = useStages(s => {
      const stage = s.database.scenarios[scenario].find(stage => stage.id === s.active.stage && s.active.scenario === scenario);
      const lastEvent = Math.max(0, ...(stage?.events.filter(event => event.at <= s.elapsed).map(event => event.at) ?? []));
      return `${s.cycle}:${lastEvent}`;
   });
   return useMemo(() => {
      const stage = database.scenarios[scenario].find(stage => active.scenario === scenario && stage.id === active.stage)
         ?? database.scenarios[scenario].find(stage => stage.scene);
      const elapsed = active.scenario === scenario ? Number(boundary.split(":")[1]) : 0;
      return { stage, elapsed, profiles, profile: stageControls(base, stage, elapsed) };
   }, [database, active, scenario, profiles, base, boundary]);
}
