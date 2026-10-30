import { useEffect, useRef } from "react";
import { createPortraitTimeline, type PortraitResource } from "./portraitTimeline";
import PortraitWeather from "./PortraitWeather";
import type { PortraitWeatherEvent } from "./portraitWeatherEvents";
export type { PortraitClip, PortraitResource } from "./portraitTimeline";

/** Plays character-independent image sequences without rendering React every frame. */
export default function AnimatedPortrait({ resource, alt, paused = false, weather = "none" }: {
  resource: PortraitResource;
  alt: string;
  paused?: boolean;
  weather?: PortraitWeatherEvent;
}) {
  const host = useRef<HTMLSpanElement>(null);
  const sources = [...new Set([resource.base, ...resource.clips.flatMap(clip => clip.frames.map(frame => frame.src))])];

  useEffect(() => {
    const images = Array.from(host.current!.querySelectorAll("img"));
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
          keys.push({ offset: time / duration, visibility: image.getAttribute("src") === frame.src ? "visible" : "hidden", easing: "steps(1, end)" });
          time += frame.durationMs;
        });
        keys.push({ offset: 1, visibility: image.getAttribute("src") === timeline[0].src ? "visible" : "hidden" });
        animations.push(image.animate(keys, { duration, iterations: Infinity }));
      }
    };
    // Decode every frame before starting; a missing asset leaves the base portrait visible.
    Promise.all(images.map(image => image.decode())).then(() => { ready = true; play(); }).catch(() => {});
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
    {sources.map(src => <img key={src} src={src} alt="" aria-hidden="true" draggable={false} style={{ visibility: src === resource.base ? "visible" : "hidden" }} />)}
    <PortraitWeather event={weather} paused={paused} />
  </span>;
}
