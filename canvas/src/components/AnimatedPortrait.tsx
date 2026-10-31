import { useEffect, useId, useRef } from "react";
import { portraitTintMatrix, type PortraitSkyWeather, type PortraitTint, type PortraitTintColors } from "./portraitTint";
import { createPortraitTimeline, type PortraitResource } from "./portraitTimeline";
import PortraitWeather from "./PortraitWeather";
import PortraitImage from "./PortraitImage";
import { decodePortrait } from "./portraitSheet";
import type { PortraitWeatherEvent } from "./portraitWeatherEvents";
export type { PortraitClip, PortraitResource } from "./portraitTimeline";

/** Plays character-independent image sequences without rendering React every frame. */
export default function AnimatedPortrait({ resource, alt, paused = false, weather = "none", hour = 12, tint = "auto", tintIntensity = 0.35, skyWeather = "clear", tintColors }: {
  resource: PortraitResource;
  alt: string;
  paused?: boolean;
  weather?: PortraitWeatherEvent;
  hour?: number;
  tint?: PortraitTint;
  tintIntensity?: number;
  skyWeather?: PortraitSkyWeather;
  tintColors?: PortraitTintColors;
}) {
  const host = useRef<HTMLSpanElement>(null);
  const filterId = `portrait-tint-${useId().replace(/:/g, "")}`;
  const effectiveWeather = skyWeather === "clear" && (weather === "rain" || weather === "hail") ? "overcast" : skyWeather;
  const matrix = portraitTintMatrix(hour, tint, tintIntensity, effectiveWeather, tintColors);
  const sources = [...new Set([resource.base, ...resource.clips.flatMap(clip => clip.frames.map(frame => frame.src))])];

  useEffect(() => {
    const images = Array.from(host.current!.querySelectorAll<HTMLElement>("[data-portrait-src]"));
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let disposed = false;
    let ready = false;
    let animations: Animation[] = [];
    const stop = () => {
      animations.forEach(animation => animation.cancel());
      animations = [];
    };
    const play = () => {
      stop();
      if (!ready || disposed || paused || motion.matches || document.hidden) return;
      const timeline = createPortraitTimeline(resource);
      if (!timeline.length || timeline.some(frame => frame.durationMs <= 0 || !Number.isFinite(frame.durationMs))) return;
      const duration = timeline.reduce((sum, frame) => sum + frame.durationMs, 0);
      for (const image of images) {
        let time = 0;
        const keys: Keyframe[] = [];
        timeline.forEach(frame => {
          keys.push({ offset: time / duration, visibility: image.dataset.portraitSrc === frame.src ? "visible" : "hidden", easing: "steps(1, end)" });
          time += frame.durationMs;
        });
        keys.push({ offset: 1, visibility: image.dataset.portraitSrc === timeline[0].src ? "visible" : "hidden" });
        animations.push(image.animate(keys, { duration, iterations: Infinity }));
      }
    };
    // Decode every frame before starting; a missing asset leaves the base portrait visible.
    Promise.all(sources.map(decodePortrait)).then(() => { ready = true; play(); }).catch(() => {});
    motion.addEventListener("change", play);
    document.addEventListener("visibilitychange", play);
    return () => {
      disposed = true;
      stop();
      motion.removeEventListener("change", play);
      document.removeEventListener("visibilitychange", play);
    };
  }, [resource, paused]);

  return <span ref={host} role="img" aria-label={alt} style={{ position: "absolute", inset: 0 }}>
    <svg width="0" height="0" aria-hidden="true" style={{ position: "absolute", pointerEvents: "none" }}><defs>
      <filter id={filterId} colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values={matrix ?? "1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0"} /></filter>
    </defs></svg>
    <span className="animated-portrait-artwork" style={{ position: "absolute", inset: "calc(-1 * var(--portrait-artwork-overflow, 0px)) calc(-1 * var(--portrait-artwork-overflow, 0px)) 0" }}>
      {sources.map(src => <PortraitImage key={src} src={src} alt="" style={{ visibility: src === resource.base ? "visible" : "hidden", ...(matrix ? { filter: `url(#${filterId}) drop-shadow(0 5px 3px #080d2530)` } : {}) }} />)}
    </span>
    <PortraitWeather event={weather} paused={paused} />
  </span>;
}
