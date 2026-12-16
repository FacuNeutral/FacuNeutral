import { useEffect, useId, useRef, useState, type ComponentProps } from "react";
import AnimatedPortrait from "@/iagro/use-cases/components/AnimatedPortrait";
import { decodePortrait } from "@/iagro/use-cases/components/portraitSheet";
import { useTransitionHour } from "@/iagro/use-cases/components/useTransitionHour";

type Snapshot = ComponentProps<typeof AnimatedPortrait> & { characterId: string; transitionKey: string; hourTransitionSeconds?: number };

/** Disintegrate and rebuild the character in half a second without changing its size. */
export default function ScenarioPortrait(props: Snapshot) {
  const hour = useTransitionHour(props.hour ?? 12, props.hourTransitionSeconds);
  const [shown, setShown] = useState(props);
  const displayed = useRef(props);
  const latest = useRef(props);
  const filter = `portrait-dissolve-${useId().replace(/:/g, "")}`;
  const threshold = useRef<SVGFEFuncAElement>(null);
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    latest.current = props;
    if (displayed.current.transitionKey === props.transitionKey && displayed.current.characterId === props.characterId) displayed.current = props;
  });
  useEffect(() => {
    if (displayed.current.transitionKey === props.transitionKey && displayed.current.characterId === props.characterId) return;
    setShown(displayed.current);
    let frame = 0;
    let disposed = false;
    const paint = (coverage: number) => {
      // Keep a fully hidden interval around the swap so no replacement is visible.
      const progress = Math.max(0, (coverage - .16) / .84);
      threshold.current?.setAttribute("intercept", String(progress * 22 - 21));
      host.current?.style.setProperty("--portrait-dissolve-filter", coverage < 1 ? `url(#${filter})` : "none");
      host.current?.style.setProperty("--portrait-circle-scale", String(.7 + .3 * coverage));
      host.current?.style.setProperty("--portrait-circle-rotation", `${360 * (1 - coverage)}deg`);
    };
    const replace = () => { displayed.current = latest.current; setShown(latest.current); };
    const run = async () => {
      const next = latest.current.resource;
      try { await Promise.all([...new Set([next.base, ...next.clips.flatMap(clip => clip.frames.map(frame => frame.src))])].map(decodePortrait)); }
      catch { return; }
      if (disposed) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { replace(); paint(1); return; }
      const start = performance.now();
      let swapped = false;
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / 500);
        if (t >= .5 && !swapped) { replace(); swapped = true; }
        paint(Math.abs(2 * t - 1));
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };
    void run();
    return () => { disposed = true; cancelAnimationFrame(frame); paint(1); };
  }, [props.transitionKey, props.characterId, filter]);
  const active = shown.transitionKey === props.transitionKey && shown.characterId === props.characterId ? props : shown;
  const { characterId, transitionKey, hourTransitionSeconds, ...portrait } = active;
  return <div ref={host} className="story-portrait" data-character={characterId} data-transition-key={transitionKey}>
    <span className="story-portrait-trail" aria-hidden="true" />
    <svg width="0" height="0" aria-hidden="true" style={{ position: "absolute", pointerEvents: "none" }}><defs>
      <filter id={filter} x="-60%" y="-60%" width="220%" height="220%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="1" seed="17" result="noise" />
        <feColorMatrix in="noise" type="matrix" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 1 0 0 0 0" />
        <feComponentTransfer result="dissolve"><feFuncA ref={threshold} type="linear" slope="22" intercept="1" /></feComponentTransfer>
        <feComposite in="SourceGraphic" in2="dissolve" operator="in" />
      </filter>
    </defs></svg>
    <div className="story-portrait-mask">
      <AnimatedPortrait key={`${transitionKey}:${characterId}`} {...portrait} hour={hour} />
    </div>
  </div>;
}
