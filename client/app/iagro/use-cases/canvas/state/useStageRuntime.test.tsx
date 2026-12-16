// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { useStageRuntime } from "./useStageRuntime";
import { useStages } from "./stagesStore";
import { controlsDatabaseSchema } from "../data/scenarioControls";
import controls from "../data/scneraies.json";
import { ventilationAnimation } from "../scene/simulation/stageRuntime";

it("notifies the scene when manual ventilation switches to the ammonia rule", () => {
   const original = useStages.getState();
   const response = original.database.scenarios["air-quality"][1];
   const stage = { ...response, ventilation: { ...response.ventilation!, ammoniaPpm: 10 } };
   useStages.setState({ active: { scenario: "air-quality", stage: stage.id }, elapsed: 0,
      database: { ...original.database, scenarios: { ...original.database.scenarios, "air-quality": [stage] } } });
   const base = controlsDatabaseSchema.parse(controls).profiles["air-quality"];
   const { result, unmount } = renderHook(() => useStageRuntime(base, "air-quality"));
   try {
      expect(ventilationAnimation(result.current.stage!, result.current.elapsed)).toBe("high");
      act(() => useStages.setState({ elapsed: 3 }));
      expect(ventilationAnimation(result.current.stage!, result.current.elapsed)).toBe("off");
      act(() => useStages.setState({ database: { ...original.database, scenarios: {
         ...original.database.scenarios, "air-quality": [{ ...stage, ventilation: { ...stage.ventilation, ammoniaPpm: 35 } }],
      } } }));
      expect(ventilationAnimation(result.current.stage!, result.current.elapsed)).toBe("high");
   } finally {
      unmount();
      useStages.setState(original);
   }
});
