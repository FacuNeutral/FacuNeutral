import { useLayoutEffect, useState } from "react";
import type { LoadingSnapshot } from "../core/loadingContext";

const FIRST_PERCENT = 1;
const TICK_MS = 750;

export function useDisplayedLoadingProgress(snapshot: LoadingSnapshot, active = true) {
   const [shown, setShown] = useState(FIRST_PERCENT);
   const progress = snapshot.complete ? 100 : Math.min(99, Math.max(shown, snapshot.progress));
   // Keep real advances as the starting point for subsequent visual ticks.
   if (!active && shown !== FIRST_PERCENT) setShown(FIRST_PERCENT);
   else if (active && !snapshot.complete && progress > shown) setShown(progress);

   const ticking = active && !snapshot.complete && !snapshot.error && progress < 99;
   useLayoutEffect(() => {
      if (!ticking) return;
      const started = performance.now();
      let appliedTicks = 0;
      const timer = window.setInterval(() => {
         const elapsedTicks = Math.floor((performance.now() - started) / TICK_MS);
         const pending = elapsedTicks - appliedTicks;
         if (pending <= 0) return;
         appliedTicks = elapsedTicks;
         setShown(value => Math.min(99, value + pending));
      }, TICK_MS);
      return () => window.clearInterval(timer);
   }, [ticking]);

   return active ? progress : 100;
}
