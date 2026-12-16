import { useLayoutEffect, useRef, useState } from "react";
import { dashboard } from "../config/dashboard";
import { formatReading, type DashboardReading } from "../data/dashboardSnapshot";

const numberFormat = new Intl.NumberFormat(dashboard.initial.locale, { maximumFractionDigits: 3 });
const updateTint = "color-mix(in srgb, currentColor 72%, var(--farm-accent-ink))";
const numericUpdateIntervalMs = 750;

/** Coalesce fast scenario updates into the latest reading every 750 ms. */
function usePacedValue(value: number | string) {
   const [displayed, setDisplayed] = useState(value);
   const lastUpdate = useRef<number>(null);
   useLayoutEffect(() => {
      if (Object.is(value, displayed)) return;
      const now = performance.now();
      const remaining = lastUpdate.current === null ? 0 : numericUpdateIntervalMs - (now - lastUpdate.current);
      const commit = () => {
         lastUpdate.current = performance.now();
         setDisplayed(value);
      };
      if (typeof value !== "number" || typeof displayed !== "number" || remaining <= 0) {
         commit();
         return;
      }
      // New inputs replace the pending value without postponing its deadline.
      const timer = window.setTimeout(commit, remaining);
      return () => window.clearTimeout(timer);
   }, [value, displayed]);
   return displayed;
}

/** Place-value keys keep unchanged digits mounted across carries and separators. */
function numberCharacters(value: number) {
   const parts = numberFormat.formatToParts(value);
   let integerPlace = parts.filter(part => part.type === "integer").reduce((count, part) => count + part.value.length, 0);
   return parts.flatMap(part => {
      if (part.type === "integer") return [...part.value].map(character => ({ character, key: `integer:${--integerPlace}`, digit: true }));
      if (part.type === "fraction") return [...part.value].map((character, index) => ({ character, key: `fraction:${index}`, digit: true }));
      return [{ character: part.value, key: `${part.type}:${integerPlace}`, digit: false }];
   });
}

function RollingDigit({ character, value }: { character: string; value: number }) {
   const outgoing = useRef<HTMLSpanElement>(null);
   const incoming = useRef<HTMLSpanElement>(null);
   const previous = useRef({ character, value });
   const lastUpdate = useRef<number>(null);

   useLayoutEffect(() => {
      const from = previous.current;
      previous.current = { character, value };
      const first = outgoing.current!;
      const second = incoming.current!;
      first.textContent = character;
      second.textContent = "";
      if (from.character === character) return;

      const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
      if (preference.matches || !dashboard.appearance.dataMotionMs) return;
      const now = performance.now();
      const cadence = lastUpdate.current === null ? 800 : now - lastUpdate.current;
      lastUpdate.current = now;
      const duration = Math.min(dashboard.appearance.dataMotionMs, 650, Math.max(80, cadence * .8));
      const direction = value >= from.value ? 1 : -1;
      first.textContent = from.character;
      second.textContent = character;
      const options: KeyframeAnimationOptions = { duration, easing: "cubic-bezier(.22,.68,.24,1)" };
      const animations = [
         first.animate([
            { transform: "translateY(0)", color: "inherit" },
            { transform: `translateY(${-direction * 100}%)`, color: updateTint },
         ], options),
         second.animate([
            { transform: `translateY(${direction * 100}%)`, color: updateTint },
            { transform: "translateY(0)", color: "inherit" },
         ], options),
      ];
      const finish = () => {
         first.textContent = character;
         second.textContent = "";
         animations.forEach(animation => animation.cancel());
      };
      animations[1].onfinish = finish;
      const reduceMotion = () => { if (preference.matches) finish(); };
      preference.addEventListener("change", reduceMotion);
      return () => {
         animations[1].onfinish = null;
         finish();
         preference.removeEventListener("change", reduceMotion);
      };
   }, [character, value]);

   return <span className="farm-value-digit">
      <span ref={outgoing}>{character}</span><span ref={incoming} />
   </span>;
}

function LiveText({ value }: { value: string }) {
   const display = useRef<HTMLSpanElement>(null);
   const previous = useRef(value);
   useLayoutEffect(() => {
      const changed = previous.current !== value;
      previous.current = value;
      if (!changed || !dashboard.appearance.dataMotionMs || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const animation = display.current!.animate(
         [{ opacity: .55, color: updateTint }, { opacity: 1, color: "inherit" }],
         { duration: dashboard.appearance.dataMotionMs, easing: "ease-out" },
      );
      return () => animation.cancel();
   }, [value]);
   return <span ref={display} aria-hidden="true">{value}</span>;
}

export default function LiveValue({ value: incomingValue }: { value: number | string }) {
   const value = usePacedValue(incomingValue);
   const numeric = typeof value === "number";
   const formatted = numeric ? formatReading(value) : value;
   return <span className="farm-live-value">
      <span className="sr-only">{formatted}</span>
      {numeric ? <span className="farm-value-counter" aria-hidden="true">
         {numberCharacters(value).map(({ character, key, digit }) => digit
            ? <RollingDigit key={key} character={character} value={value} />
            : <span key={key} className="farm-value-separator">{character}</span>)}
      </span> : <LiveText value={value} />}
   </span>;
}

export function LiveReadingUnit({ reading }: { reading: DashboardReading }) {
   return reading.total === undefined ? reading.unit : <>de <LiveValue value={reading.total} /> {reading.unit}</>;
}
