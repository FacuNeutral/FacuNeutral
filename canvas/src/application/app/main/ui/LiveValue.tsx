import { useLayoutEffect, useRef } from "react";
import { dashboard } from "../config/dashboard";
import { formatReading, type DashboardReading } from "../data/dashboardSnapshot";

const updateTint = "color-mix(in srgb, currentColor 72%, var(--farm-accent-ink))";

function precision(value: number) {
   for (const scale of [1, 10, 100]) {
      if (Math.round(value * scale) / scale === value) return scale;
   }
   return 1000;
}

export default function LiveValue({ value }: { value: number | string }) {
   const display = useRef<HTMLSpanElement>(null);
   const outgoing = useRef<HTMLSpanElement>(null);
   const incoming = useRef<HTMLSpanElement>(null);
   const target = useRef(value);
   const current = useRef(value);
   const highlight = useRef<Animation>(null);
   const lastUpdate = useRef<number>(null);
   const numeric = typeof value === "number";
   const formatted = numeric ? formatReading(value) : value;

   useLayoutEffect(() => {
      const element = display.current!;
      const first = outgoing.current;
      const second = incoming.current;
      const previous = target.current;
      target.current = value;
      const fullDuration = dashboard.appearance.dataMotionMs;
      const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
      const from = current.current;
      let frame = 0;
      const finish = () => {
         current.current = value;
         if (first && second) {
            first.textContent = formatted;
            second.textContent = "";
            first.style.transform = "";
            second.style.transform = "";
         }
      };

      if (value === from || !fullDuration || preference.matches) {
         finish();
         return;
      }

      if (!first || !second || typeof value === "string" || typeof from === "string") {
         finish();
         highlight.current?.cancel();
         highlight.current = element.animate(
            [{ opacity: .55, color: updateTint }, { opacity: 1, color: "inherit" }],
            { duration: fullDuration, easing: "ease-out" },
         );
      } else {
         if (highlight.current?.playState !== "running") {
            highlight.current = element.animate(
               [{ color: "inherit" }, { color: updateTint }, { color: "inherit" }],
               { duration: fullDuration, easing: "ease-in-out" },
            );
         }
         const scale = Math.max(precision(value), precision(typeof previous === "number" ? previous : from));
         const steps = Math.max(1, Math.min(8, Math.round(Math.abs(value - from) * scale)));
         const direction = Math.sign(value - from);
         const stepValue = (step: number) => Math.round((from + (value - from) * step / steps) * scale) / scale || 0;
         let visibleStep = -1;
         const start = performance.now();
         const cadence = lastUpdate.current === null ? fullDuration : start - lastUpdate.current;
         lastUpdate.current = start;
         // Keep streaming readings moving when new samples arrive mid-roll.
         const duration = Math.min(fullDuration, Math.max(60, cadence * 1.6));
         const update = (now: number) => {
            const progress = Math.max(0, Math.min(1, (now - start) / duration));
            if (progress === 1) {
               finish();
               return;
            }
            const position = progress * progress * (3 - 2 * progress) * steps;
            const step = Math.min(steps - 1, Math.floor(position));
            const offset = position - step;
            if (step !== visibleStep) {
               first.textContent = formatReading(stepValue(step));
               second.textContent = formatReading(stepValue(step + 1));
               visibleStep = step;
            }
            current.current = stepValue(step + (offset >= .5 ? 1 : 0));
            first.style.transform = `translateY(${-direction * offset * 100}%)`;
            second.style.transform = `translateY(${direction * (1 - offset) * 100}%)`;
            frame = requestAnimationFrame(update);
         };
         update(start);
      }

      const reduceMotion = () => {
         if (!preference.matches) return;
         cancelAnimationFrame(frame);
         highlight.current?.cancel();
         finish();
      };
      preference.addEventListener("change", reduceMotion);
      return () => {
         cancelAnimationFrame(frame);
         preference.removeEventListener("change", reduceMotion);
      };
   }, [value, formatted]);

   return <span className="farm-live-value">
      <span className="sr-only">{formatted}</span>
      {numeric ? <span ref={display} className="farm-value-counter" aria-hidden="true">
         <span ref={outgoing} /><span ref={incoming} />
      </span> : <span ref={display} aria-hidden="true">{value}</span>}
   </span>;
}

export function LiveReadingUnit({ reading }: { reading: DashboardReading }) {
   return reading.total === undefined ? reading.unit : <>de <LiveValue value={reading.total} /> {reading.unit}</>;
}
