import { useLayoutEffect, useRef, useState } from "react";
import type { Settings } from "./particles";

export type Pose = Pick<Settings, "yaw" | "pitch">;

// Use a single frame loop even when pointer events arrive faster than display frames.
export function useDisplayPose({ yaw, pitch }: Pose) {
   const [display, setDisplay] = useState({ yaw, pitch });
   const motion = useRef({ current: display, target: display, frame: 0, last: 0, deadline: 0 });

   useLayoutEffect(() => {
      const state = motion.current;
      return () => {
         cancelAnimationFrame(state.frame);
         state.frame = 0;
      };
   }, []);

   useLayoutEffect(() => {
      const state = motion.current;
      state.target = { yaw, pitch };
      const now = performance.now();
      const direct = Math.abs(yaw - state.current.yaw) < .065 ||
         window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      state.deadline = direct ? now : now + 115;

      function advance(time: number) {
         const { target, current } = state;
         const mix = 1 - Math.exp(-Math.max(0, time - state.last) / 32);
         const remaining = target.yaw - current.yaw;
         const done = time >= state.deadline || Math.abs(remaining) < .008;
         state.current = done ? target : {
            yaw: current.yaw + remaining * mix,
            pitch: current.pitch + (target.pitch - current.pitch) * mix,
         };
         setDisplay(state.current);
         state.last = time;
         state.frame = done ? 0 : requestAnimationFrame(advance);
      }

      if (direct) {
         cancelAnimationFrame(state.frame);
         advance(now);
      } else if (!state.frame) {
         state.last = now;
         state.frame = requestAnimationFrame(advance);
      }
   }, [yaw, pitch]);
   return display;
}
