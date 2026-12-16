import { useEffect, useId, useRef, useState } from "react";
import terrainUrl from "@/iagro/use-cases/assets/images/environment-introduction/terrain.webp";
import structuresUrl from "@/iagro/use-cases/assets/images/environment-introduction/structures.webp";
import entitiesUrl from "@/iagro/use-cases/assets/images/environment-introduction/entities.webp";
import "./introduction-backdrop.css";

const IMAGES = [terrainUrl, structuresUrl, entitiesUrl];
const HOLD_MS = 1100;
const DISSOLVE_MS = 950;

/** Prepare a repeatable noise texture once, rather than evaluating turbulence every frame. */
function createNoiseTexture() {
   const canvas = document.createElement("canvas");
   canvas.width = 512; canvas.height = 288;
   const context = canvas.getContext("2d");
   if (!context) return "";
   const pixels = context.createImageData(canvas.width, canvas.height);
   const hash = (x: number, y: number) => {
      let value = Math.imul(x + 17, 374761393) ^ Math.imul(y + 31, 668265263);
      value = Math.imul(value ^ (value >>> 13), 1274126177);
      return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
   };
   for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
      const gx = x / 12, gy = y / 12, ix = Math.floor(gx), iy = Math.floor(gy);
      const tx = gx - ix, ty = gy - iy;
      const top = hash(ix, iy) * (1 - tx) + hash(ix + 1, iy) * tx;
      const bottom = hash(ix, iy + 1) * (1 - tx) + hash(ix + 1, iy + 1) * tx;
      const value = Math.round(255 * (.65 * (top * (1 - ty) + bottom * ty) + .35 * hash(x + 1000, y + 1000)));
      const offset = (y * canvas.width + x) * 4;
      pixels.data[offset] = pixels.data[offset + 1] = pixels.data[offset + 2] = value;
      pixels.data[offset + 3] = 255;
   }
   context.putImageData(pixels, 0, 0);
   return canvas.toDataURL("image/png");
}

/** Authored screenshots illustrate construction; they never claim to be live scene renders. */
export default function IntroductionBackdrop({ progress, complete }: { progress: number; complete: boolean }) {
   const filterId = `introduction-dissolve-${useId().replace(/:/g, "")}`;
   const [noise] = useState(() => complete ? "" : createNoiseTexture());
   const [ready, setReady] = useState(false);
   const [current, setCurrent] = useState(() => complete ? 2 : 0);
   const [transition, setTransition] = useState<{ from: number; to: number } | null>(null);
   const threshold = useRef<SVGFEFuncAElement>(null);
   const target = complete || progress >= 70 ? 2 : progress >= 25 ? 1 : 0;
   useEffect(() => {
      let cancelled = false;
      void Promise.all(IMAGES.map(async src => {
         const image = new Image(); image.src = src; await image.decode();
      })).then(() => { if (!cancelled) setReady(true); }).catch(() => { /* Retain the first illustration if a later asset cannot decode. */ });
      return () => { cancelled = true; };
   }, []);
   useEffect(() => {
      if (!ready || transition || current >= target) return;
      // Never skip the structures image, including when a cached game loads immediately.
      const timer = window.setTimeout(() => setTransition({ from: current, to: current + 1 }), HOLD_MS);
      return () => window.clearTimeout(timer);
   }, [ready, current, target, transition]);
   useEffect(() => {
      if (!transition) return;
      const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
      const duration = motion.matches || !noise ? 0 : DISSOLVE_MS;
      const started = performance.now();
      let request = 0, lastPaint = -Infinity;
      const tick = (now: number) => {
         const fraction = duration ? Math.min(1, (now - started) / duration) : 1;
         if (now - lastPaint >= 1000 / 30 || fraction === 1) {
            threshold.current?.setAttribute("intercept", String(1 - fraction * 25));
            lastPaint = now;
         }
         if (fraction < 1) request = requestAnimationFrame(tick);
         else { setCurrent(transition.to); setTransition(null); }
      };
      threshold.current?.setAttribute("intercept", "1");
      request = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(request);
   }, [transition, noise]);
   return <div className="introduction-backdrop" data-stage={IMAGES[current] === terrainUrl ? "terrain" : current === 1 ? "structures" : "entities"} data-transitioning={Boolean(transition)} data-illustrative="true" aria-hidden="true">
      {noise && <svg className="introduction-backdrop-filters" width="0" height="0"><defs>
         <filter id={filterId} x="0%" y="0%" width="100%" height="100%" primitiveUnits="objectBoundingBox" colorInterpolationFilters="sRGB">
            <feImage href={noise} x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="noise" />
            <feColorMatrix in="noise" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  1 0 0 0 0" result="noise-alpha" />
            <feComponentTransfer in="noise-alpha" result="dissolve"><feFuncA ref={threshold} type="linear" slope="24" intercept="1" /></feComponentTransfer>
            <feComposite in="SourceGraphic" in2="dissolve" operator="in" />
         </filter>
      </defs></svg>}
      <div className="introduction-backdrop-images">
         <img src={IMAGES[transition?.to ?? current]} alt="" draggable={false} />
         {transition && <img className="introduction-backdrop-outgoing" src={IMAGES[transition.from]} alt="" draggable={false} style={{ filter: `url(#${filterId})` }} />}
      </div>
   </div>;
}
