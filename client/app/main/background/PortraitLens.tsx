import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Settings } from "./particles";
import { views } from "./poses";
import type { Preferences } from "./useLabPreferences";

type Lens = Preferences["lens"];

export function LensControls({ options, change }: { options: Lens; change: (value: Lens) => void }) {
   const sliders = [
      ["radiusPx", "Radio 3D", 19, 252, "px"],
      ["feather", "Suavizado", 0, 60, "%"],
      ["wave", "Vibración al hacer clic", 0, 100, "%"],
   ] as const;
   return <details className="bg-lens-controls">
      <summary>Mouse · Lupa 3D</summary>
      <label><input type="checkbox" checked={options.enabled}
         onChange={e => change({ ...options, enabled: e.target.checked })} /> Activar lupa</label>
      {sliders.map(([key, label, min, max, unit]) => <label key={key}>{label} <output>{options[key]}{unit}</output>
         <input type="range" min={min} max={max} value={options[key]}
            onChange={e => change({ ...options, [key]: +e.target.value })} />
      </label>)}
   </details>;
}

type Props = { lastMouse: RefObject<PointerEvent | null>; options: Lens; src: string; settings: Settings; yaw: number; pitch: number };

export function PortraitLens({ lastMouse, options, src, settings, yaw, pitch }: Props) {
   const model = useRef<HTMLCanvasElement>(null);
   const border = useRef<SVGSVGElement>(null);
   const refresh = useRef<(() => void) | null>(null);
   const silhouette = useRef<number[]>([]);
   const [draw, setDraw] = useState<(value: Settings) => void>();
   const [failed, setFailed] = useState(false);
   const { binary, original, tint, size, density, animateBits } = settings;

   useEffect(() => {
      const controller = new AbortController();
      const target = model.current!;
      const images = views.slice(0, 4).map(url => {
         const image = new Image();
         image.src = url;
         return image;
      });
      Promise.all([import("./particles"), Promise.all(images.map(image => image.decode()))])
         .then(([module]) => module.createPortrait(target, images, controller.signal, false))
         .then(render => { if (!controller.signal.aborted) setDraw(() => render); })
         .catch(() => { if (!controller.signal.aborted) setFailed(true); });
      return () => controller.abort();
   }, []);

   useLayoutEffect(() => {
      draw?.({ binary, original, tint, size, density, animateBits, yaw, pitch });
   }, [draw, binary, original, tint, size, density, animateBits, yaw, pitch]);

   // A small alpha map keeps the lens aligned with the current pose.
   useEffect(() => {
      const image = new Image();
      image.onload = () => {
         const sample = document.createElement("canvas");
         sample.width = 48;
         sample.height = 64;
         const ctx = sample.getContext("2d")!;
         ctx.drawImage(image, 0, 0, 48, 64);
         const pixels = ctx.getImageData(0, 0, 48, 64).data;
         const points: number[] = [];
         for (let i = 0; i < 48 * 64; i++) {
            const k = i * 4;
            if (pixels[k + 3] < 128) continue;
            const x = (i % 48 + .5) / 48, y = (Math.floor(i / 48) + .5) / 64;
            points.push(x, y);
         }
         silhouette.current = points;
         refresh.current?.();
      };
      image.src = src;
      return () => { image.onload = null; };
   }, [src]);

   useEffect(() => {
      const target = model.current!;
      const portrait = target.parentElement!;
      const stage = portrait.closest(".bg-stage")!;
      const header = document.querySelector(".portfolio-section-nav");
      const outline = border.current!;
      const reduced = matchMedia("(prefers-reduced-motion: reduce)");
      const { radiusPx, feather, wave } = options;
      const alternate = getComputedStyle(stage).getPropertyValue("--mint-accent").trim();
      let inside = false, overControl = false;
      let angle = 0;
      const baseRadius = radiusPx * .6;
      const aspect = 1;
      const normalScale = .6;
      let scale = normalScale, lastScaleTime = 0;
      portrait.style.setProperty("--lens-angle", Math.atan(1 / aspect) + "rad");
      portrait.style.setProperty("--lens-soft", feather / 4 + "%");
      outline.style.setProperty("--mint-accent", alternate);
      let x = 0, y = 0, frame = 0, held = false, visible = false;
      let pressedAt = -Infinity, releasedAt = -Infinity;

      function paint(now: number) {
         frame = 0;
         if (!visible) return;
         const rect = portrait.getBoundingClientRect();
         const localX = x - rect.left, localY = y - rect.top;
         const points = silhouette.current;
         let squared = Infinity, diamondDistance = Infinity;
         for (let i = 0; i < points.length; i += 2) {
            const dx = points[i] * rect.width - localX;
            const dy = points[i + 1] * rect.height - localY;
            diamondDistance = Math.min(diamondDistance, Math.abs(dx) / aspect + Math.abs(dy));
            squared = Math.min(squared, dx * dx + dy * dy);
         }
         const distance = Math.sqrt(squared);
         const near = Math.max(0, Math.min(1, (150 - distance) / 90));
         const entered = overControl || (!!draw && distance < Math.max(inside ? 13 : 9, rect.width / 60));
         const targetScale = overControl ? normalScale
            : (1 + .3 * near * near * (3 - 2 * near)) * (entered ? 1.2 : normalScale);
         const dt = Math.max(0, Math.min(32, now - lastScaleTime));
         lastScaleTime = now;
         scale += (targetScale - scale) * (reduced.matches ? 1 : 1 - Math.exp(-dt / 55));
         if (Math.abs(scale - targetScale) < .001) scale = targetScale;
         else requestPaint();
         const radius = baseRadius * scale;
         const width = radius * aspect;
         const inset = (baseRadius * 2 * (1 - feather / 200) - 6) * scale;
         portrait.style.setProperty("--lens-size", `${2 * width}px ${radius * 2}px`);
         outline.style.setProperty("--border-offset", `${-inset / 2}px ${-inset * aspect / 2}px`);
         outline.style.width = inset * aspect + "px";
         outline.style.height = inset + "px";
         const strength = overControl || reduced.matches ? 0 : wave / 100 * Math.max(0, Math.min(1,
            (now - pressedAt) / 55, held ? 1 : 1 - (now - Math.max(releasedAt, pressedAt + 95)) / 210));
         const jitterX = strength * 4 * Math.sin(now * .13);
         const jitterY = strength * 4 * Math.cos(now * .17);
         const intersects = !overControl && diamondDistance < radius;
         portrait.style.setProperty("--diamond-radius", String(inset / 2));
         const cx = localX + jitterX, cy = localY + jitterY;
         portrait.style.setProperty("--lens-center", `${cx}px ${cy}px`);
         portrait.style.setProperty("--lens-position", `${cx - width}px ${cy - radius}px`);
         target.style.opacity = draw && intersects ? "1" : "0";
         if (draw && intersects) portrait.dataset.lens = "true";
         else delete portrait.dataset.lens;

         // The cursor spans the stage. Only the reveal mask is local to the portrait.
         if (stage.getAttribute("data-showcase") === "true") {
            outline.style.visibility = "hidden";
         } else {
            outline.style.visibility = "visible";
         }
         outline.style.translate = `${x + jitterX}px ${y + jitterY}px`;
         outline.style.opacity = ".44";
         const wireframe = overControl ? "control" : "portrait";
         if (entered !== inside || (entered && portrait.dataset.wireframe !== wireframe)) {
            inside = entered;
            if (inside) portrait.dataset.wireframe = wireframe;
            else delete portrait.dataset.wireframe;
            outline.toggleAttribute("data-wireframe", inside);
         }
         const targetAngle = inside && !reduced.matches ? 5 : 0;
         const delta = targetAngle - angle;
         angle = reduced.matches || Math.abs(delta) <= dt * .005 ? targetAngle : angle + Math.sign(delta) * dt * .005;
         portrait.style.setProperty("--diamond-turn", String(angle));
         outline.style.transform = `rotate(${angle}deg)`;
         if (angle !== targetAngle) requestPaint();
         if (intersects && wave && !reduced.matches && (strength || held)) requestPaint();
      }
      function requestPaint() {
         if (!frame) frame = requestAnimationFrame(paint);
      }
      function hide() {
         visible = held = inside = overControl = false;
         portrait.removeAttribute("data-wireframe");
         outline.removeAttribute("data-wireframe");
         angle = 0;
         outline.style.transform = "";
         outline.style.opacity = "0";
         portrait.style.removeProperty("--lens-center");
         portrait.style.removeProperty("--diamond-radius");
         portrait.style.removeProperty("--diamond-turn");
         target.style.opacity = "0";
         delete portrait.dataset.lens;
         cancelAnimationFrame(frame);
         frame = 0;
      }
      function leave(event: PointerEvent) {
         // A tap fires pointerleave immediately. Keep the reveal until the next tap.
         if (event.pointerType !== "touch" || stage.getAttribute("data-showcase") !== "true") hide();
      }
      function move(event: PointerEvent) {
         // Hit-test even during pointer capture so dragging over navigation hides the lens.
         const hit = document.elementFromPoint(event.clientX, event.clientY);
         if (!hit || hit.closest("dialog")) return hide();
         const control = hit.closest(".bg-name, .bg-intro, a, button, input, select, [role=button]");
         overControl = stage.getAttribute("data-showcase") === "true" && !!control;
         if (!overControl && (control || !stage.contains(hit) || hit.closest("header, nav, aside") ||
            (header && event.clientY <= header.getBoundingClientRect().bottom))) return hide();
         x = event.clientX;
         y = event.clientY;
         visible = true;
         requestPaint();
      }
      function down(event: PointerEvent) {
         if (event.button !== 0) return;
         move(event);
         if (!visible) return;
         held = true;
         pressedAt = performance.now();
      }
      function up() {
         if (!held) return;
         held = false;
         releasedAt = performance.now();
         requestPaint();
      }
      refresh.current = requestPaint;
      const last = lastMouse.current;
      if (last) move(last);
      else hide();
      window.addEventListener("pointermove", move, true);
      window.addEventListener("pointerdown", down, true);
      window.addEventListener("pointerup", up, true);
      window.addEventListener("pointercancel", hide);
      window.addEventListener("blur", hide);
      document.documentElement.addEventListener("pointerleave", leave);
      return () => {
         refresh.current = null;
         hide();
         window.removeEventListener("pointermove", move, true);
         window.removeEventListener("pointerdown", down, true);
         window.removeEventListener("pointerup", up, true);
         window.removeEventListener("pointercancel", hide);
         window.removeEventListener("blur", hide);
         document.documentElement.removeEventListener("pointerleave", leave);
      };
   }, [options, draw, lastMouse]);

   return <>
      <canvas ref={model} className="bg-lens-model" aria-hidden="true" />
      {createPortal(<svg ref={border} className="bg-lens-border" aria-hidden="true" viewBox="0 0 100 100"
         fill="none" stroke="var(--mint-accent)" strokeLinejoin="round">
         <path d="M50 0 100 50 50 100 0 50Z" fill="#04d57f" fillOpacity=".28" strokeWidth="1.5"
            strokeLinecap="round" strokeDasharray=".1 4" vectorEffect="non-scaling-stroke" />
         <path d="M50 0V67.5L0 50Z" fill="#9adf55" fillOpacity=".4" />
         <path d="M100 50 50 100V67.5Z" fill="#04aa91" fillOpacity=".45" />
      </svg>, document.body)}
      {failed && <p role="alert">No se pudo iniciar la lupa 3D.</p>}
   </>;
}

