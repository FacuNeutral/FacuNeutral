import { z } from "zod";
import { scenarioId, type DashboardScenario } from "./dashboard";
import source from "./dashboard-tour.json";

const targetId = z.string().regex(/^[a-z][a-z0-9-]*$/);
const milliseconds = z.number().int().nonnegative();
const event = z.enum(["entity-carried", "entity-at-door", "rescue-complete", "scan-complete"]);
export type TourEvent = z.infer<typeof event>;
const cue = z.object({
   kind: z.enum(["click", "press", "circle", "type", "set"]),
   target: targetId,
   via: z.array(targetId).optional(),
   at: z.number().nonnegative().optional(),
   when: event.optional(),
   holdMs: milliseconds.optional(),
   moveMs: milliseconds.optional(),
   circleMs: milliseconds.optional(),
   text: z.string().optional(),
   checked: z.boolean().optional(),
});
const scene = z.object({ start: targetId, steps: z.record(z.string(), z.array(cue).min(1)) });
const tour = z.object({
   schemaVersion: z.literal(1),
   timing: z.object({
      entryMs: milliseconds, moveMs: milliseconds, scrollMs: milliseconds,
      pressMs: milliseconds, circleMs: milliseconds, circleLingerMs: milliseconds,
      holdMs: milliseconds, operatorIdleMs: milliseconds,
   }),
   scenarios: z.record(scenarioId, scene),
}).parse(source);

export const tourTiming = tour.timing;

export function dashboardTour(scenario: DashboardScenario, step: string) {
   const { start, steps } = tour.scenarios[scenario];
   const cues = steps[step];
   return cues && { start, cues };
}
