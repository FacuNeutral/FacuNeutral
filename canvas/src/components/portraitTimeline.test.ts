import { expect, it } from "vitest";
import { createPortraitTimeline } from "./portraitTimeline";

it("rests on the exact base before each of three idle gestures and the following blink", () => {
  const timeline = createPortraitTimeline({ base: "neutral", clips: [
    { repeat: 3, pauseMs: 2500, frames: [{ src: "breeze", durationMs: 65 }] },
    { pauseMs: 2500, frames: [{ src: "blink", durationMs: 85 }] },
  ] });
  expect(timeline.map(frame => frame.src)).toEqual([
    "neutral", "breeze", "neutral", "breeze", "neutral", "breeze", "neutral", "blink",
  ]);
  expect(timeline.filter(frame => frame.src === "neutral").map(frame => frame.durationMs)).toEqual([2500, 2500, 2500, 2500]);
});

it("keeps continuous animations uninterrupted when no pause is configured", () => {
  const frames = [{ src: "a", durationMs: 65 }, { src: "b", durationMs: 85 }];
  expect(createPortraitTimeline({ base: "neutral", clips: [{ repeat: 2, frames }] })).toEqual([...frames, ...frames]);
});
