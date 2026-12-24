import { setFlightPath } from "./binaryFlight";
import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { paintLogo } from "./portraitLogo";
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
   const flight = useRef<HTMLCanvasElement>(null);
   const border = useRef<SVGSVGElement>(null);
   const refresh = useRef<(() => void) | null>(null);
   const ready = useRef(false);
   const launched = useRef(false);
   const silhouette = useRef<ImageData | null>(null);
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
      ready.current = !!draw;
      draw?.({ binary, original, tint, size, density, animateBits, yaw, pitch });
      refresh.current?.();
   }, [draw, binary, original, tint, size, density, animateBits, yaw, pitch]);

   // A small alpha map keeps the lens aligned with the current pose.
   useEffect(() => {
      const image = new Image();
      image.onload = () => {
         const sample = document.createElement("canvas");
         sample.width = 192;
         sample.height = 256;
         const ctx = sample.getContext("2d")!;
         ctx.drawImage(image, 0, 0, sample.width, sample.height);
         silhouette.current = ctx.getImageData(0, 0, sample.width, sample.height);
         refresh.current?.();
      };
      image.src = src;
      // Keep the last silhouette while the next pose decodes.
      return () => { image.onload = null; };
   }, [src]);

   useLayoutEffect(() => {
      const target = model.current!;
      const portrait = target.closest<HTMLElement>(".bg-portrait")!;
      const stage = portrait.closest<HTMLElement>(".bg-stage")!;
      const points = Array.from(stage.querySelectorAll<HTMLButtonElement>(".bg-portrait-labels button"));
      const finePointer = matchMedia("(any-pointer: fine)");
      const badge = stage.querySelector<HTMLElement>(".bg-name small");
      const icon = document.querySelector<SVGSVGElement>(".canvas-project-parent .canvas-portfolio-icon");
      const brand = document.querySelector(".canvas-site-brand .canvas-signature-logo");
      const logo = flight.current!;
      const outline = border.current!;
      const context = logo.getContext("2d")!;
      const reduced = matchMedia("(prefers-reduced-motion: reduce)");
      const { radiusPx, feather, wave } = options;
      const scale = 1.56;
      const radius = radiusPx * .6 * scale;
      const inset = radius * 2 * (1 - feather / 200) - 6 * scale;
      portrait.style.setProperty("--lens-size", `${radius * 2}px ${radius * 2}px`);
      outline.style.width = outline.style.height = inset + "px";
      portrait.style.setProperty("--lens-soft", feather / 4 + "%");
      let x = 0, y = 0, known = false, frame = 0, held = false, visible = false, overPoint = false;
      let pressedAt = -Infinity, releasedAt = -Infinity;
      let diameter = 0, ratio = 1;
      let start = 0, sentAt = 0, cancelled = false;
      const enterMs = 460, flightMs = 360 * 1.4, drawMs = 560 * 1.4, travelMs = 380;
      const ease = (t: number) => t * t * (3 - 2 * t);
      if (badge && !launched.current && !reduced.matches && finePointer.matches) {
         stage.dataset.launch = "waiting";
         // Wait for the actual title, signature and action animations, including their delays.
         const intro = Array.from(stage.querySelectorAll(".bg-name h2, .bg-intro, .bg-actions, .bg-highlights"))
            .flatMap(group => group.getAnimations({ subtree: true }))
            .filter(animation => animation instanceof CSSAnimation && animation.effect?.getTiming().iterations === 1);
         Promise.allSettled(intro.map(animation => animation.finished)).then(() => {
            if (cancelled) return;
            stage.dataset.launch = "flying";
            icon?.setAttribute("data-away", "");
            requestPaint();
         });
      }

      function resize() {
         diameter = 2 * (icon?.getBoundingClientRect().width || Number(icon?.getAttribute("width")) || 20.9);
         ratio = Math.min(2, devicePixelRatio);
         logo.width = logo.height = Math.ceil((diameter + 4) * ratio);
         logo.style.width = logo.style.height = diameter + 4 + "px";
         requestPaint();
      }

      function emissionJitter(now: number, sending: boolean) {
         if (!sending || reduced.matches) return [0, 0];
         requestPaint();
         return [2 * Math.sin(now * .13), 1.6 * Math.cos(now * .17)];
      }

      function solid(now: number, px: number, py: number, size = diameter) {
         const half = diameter / 2 + 2;
         logo.style.translate = `${px - half}px ${py - half}px`;
         logo.hidden = false;
         context.clearRect(0, 0, logo.width, logo.height);
         context.save();
         context.translate(logo.width / 2, logo.height / 2);
         context.scale(ratio, ratio);
         paintLogo(context, reduced.matches ? 0 : now, 0, size / 2);
         context.restore();
      }

      function launch(now: number, label: HTMLElement, rect: DOMRect) {
         if (stage.dataset.launch === "waiting") return true;
         start ||= now;
         const elapsed = Math.max(0, now - start);
         if (elapsed >= enterMs && stage.dataset.launch === "flying") {
            sentAt = now;
            stage.dataset.launch = "sending";
            label.style.setProperty("--flight-cycle", flightMs * 2 + "ms");
         }
         if (now - sentAt >= flightMs && stage.dataset.launch === "sending") {
            stage.dataset.launch = "drawing";
         }
         const box = label.getBoundingClientRect();
         const center = box.left + box.width / 2;
         const middle = box.top + box.height / 2;
         const card = stage.querySelector(".bg-featured")?.getBoundingClientRect();
         const edge = card && card.left > center ? card.left : innerWidth;
         const px = Math.min(edge - diameter / 2 - 12, center + rect.width * .54);
         const py = Math.min(innerHeight - diameter, middle + rect.height * .21);
         // Convert viewport distances to the scaled badge's local coordinates.
         const badgeScale = box.width / label.offsetWidth || 1;
         setFlightPath(label, (px - center) / badgeScale, (py - middle) / badgeScale);
         const iconBox = icon?.getBoundingClientRect();
         const home = iconBox?.width && iconBox.right > 0 ? iconBox : brand?.getBoundingClientRect();
         const entry = ease(Math.min(1, elapsed / enterMs));
         logo.style.opacity = ".8";
         if (entry < 1 && home?.width) {
            solid(now, px + (home.left + home.width / 2 - px) * (1 - entry),
               py + (home.top + home.height / 2 - py) * (1 - entry), diameter * (.5 + entry / 2));
         } else {
            const t = sentAt ? ease(Math.max(0, Math.min(1, (now - sentAt - flightMs - drawMs) / travelMs))) : 0;
            if (t > 0 && !visible) logo.style.opacity = "0";
            if (t === 1) {
               delete stage.dataset.launch;
               launched.current = true;
               hitTest();
               return false;
            }
            const [dx, dy] = emissionJitter(now, sentAt > 0 && now - sentAt < flightMs * 2);
            solid(now, px + (known ? (x - px) * t : 0) + dx, py + (known ? (y - py) * t : 0) + dy);
         }
         requestPaint();
         return true;
      }

      function hideOutline() {
         outline.style.opacity = "0";
         delete portrait.dataset.lens;
         points.forEach(point => point.removeAttribute("data-contact"));
      }

      function paint(now: number) {
         frame = 0;
         const rect = portrait.getBoundingClientRect();
         if (badge && stage.dataset.launch && launch(now, badge, rect)) return;
         const localX = x - rect.left, localY = y - rect.top;
         const mask = silhouette.current;
         let inside = visible && ready.current && overPoint;
         if (!inside && visible && ready.current && mask && localX >= 0 && localY >= 0 && localX < rect.width && localY < rect.height) {
            const col = Math.floor(localX * mask.width / rect.width);
            const row = Math.floor(localY * mask.height / rect.height);
            inside = mask.data[(row * mask.width + col) * 4 + 3] >= 128;
         }
         const stream = visible && stage.querySelector(".bg-portrait-labels [data-target] .bg-point-stream");
         const [dx, dy] = emissionJitter(now, !!stream && stream.getClientRects().length > 0);
         logo.style.opacity = visible && !inside && finePointer.matches ? ".8" : "0";
         if (known && finePointer.matches) solid(now, x + dx, y + dy);
         outline.style.translate = `${x - inset / 2}px ${y - inset / 2}px`;
         if (!inside) {
            hideOutline();
            return;
         }
         const strength = reduced.matches ? 0 : wave / 100 * Math.max(0, Math.min(1,
            (now - pressedAt) / 55, held ? 1 : 1 - (now - Math.max(releasedAt, pressedAt + 95)) / 210));
         const jitterX = dx + strength * 4 * Math.sin(now * .13);
         const jitterY = dy + strength * 4 * Math.cos(now * .17);
         const cx = localX + jitterX, cy = localY + jitterY;
         // Two axis-aligned diamonds touch when their Manhattan radii overlap.
         if (points.length) {
            const pointRadius = parseFloat(getComputedStyle(points[0], "::before").width) / Math.SQRT2;
            let closest = -1;
            let nearest = inset / 2 + pointRadius;
            points.forEach((point, index) => {
               const box = point.getBoundingClientRect();
               const distance = Math.abs(x - box.left - box.width / 2)
                  + Math.abs(y - box.top - box.height / 2);
               if (distance <= nearest) {
                  nearest = distance;
                  closest = index;
               }
            });
            points.forEach((point, index) => {
               if (index === closest && !point.hasAttribute("data-contact")) {
                  point.dispatchEvent(new Event("portraitcontact", { bubbles: true }));
               }
               point.toggleAttribute("data-contact", index === closest);
            });
         }
         portrait.style.setProperty("--lens-position", `${cx - radius}px ${cy - radius}px`);
         outline.style.translate = `${x + jitterX - inset / 2}px ${y + jitterY - inset / 2}px`;
         outline.style.opacity = ".8";
         portrait.dataset.lens = "true";
         if (wave && !reduced.matches && (strength || held)) requestPaint();
      }
      function requestPaint() {
         if (!frame) frame = requestAnimationFrame(paint);
      }
      function hide() {
         stage.dispatchEvent(new Event("cursorhidden"));
         visible = held = false;
         hideOutline();
         requestPaint();
      }
      function leave(event: PointerEvent) {
         // A tap fires pointerleave immediately. Keep the reveal until the next tap.
         if (event.pointerType !== "touch" || stage.getAttribute("data-showcase") !== "true") hide();
      }
      let touch = false;
      function move(event: PointerEvent) {
         // Hit-test even during pointer capture so dragging over navigation hides the lens.
         known = true;
         touch = event.pointerType === "touch";
         x = event.clientX;
         y = event.clientY;
         hitTest();
      }
      function hitTest() {
         if (!known) return;
         const hit = document.elementFromPoint(x, y);
         overPoint = !!hit?.closest(".bg-portrait-labels button");
         if (!hit || !stage.contains(hit) || (!overPoint && hit.closest(
            "dialog, header, nav, aside, a, button, input, select, textarea, summary, [role=button], .bg-featured, .bg-actions"
         ))) return hide();
         visible = true;
         if (!stage.dataset.launch && finePointer.matches && !touch) {
            stage.dispatchEvent(new MouseEvent("portraitcursor", { clientX: x, clientY: y }));
         } else {
            stage.dispatchEvent(new Event("cursorhidden"));
         }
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
      resize();
      icon?.toggleAttribute("data-away", finePointer.matches && !stage.dataset.launch);
      window.addEventListener("resize", resize);
      window.addEventListener("resize", hitTest);
      window.addEventListener("scroll", hitTest, true);
      refresh.current = requestPaint;
      stage.addEventListener("streamstart", requestPaint);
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
         cancelled = true;
         badge?.style.removeProperty("--flight-cycle");
         stage.dispatchEvent(new Event("cursorhidden"));
         window.removeEventListener("resize", resize);
         window.removeEventListener("resize", hitTest);
         window.removeEventListener("scroll", hitTest, true);
         delete stage.dataset.launch;
         refresh.current = null;
         stage.removeEventListener("streamstart", requestPaint);
         cancelAnimationFrame(frame);
         hideOutline();
         icon?.removeAttribute("data-away");
         logo.hidden = true;
         window.removeEventListener("pointermove", move, true);
         window.removeEventListener("pointerdown", down, true);
         window.removeEventListener("pointerup", up, true);
         window.removeEventListener("pointercancel", hide);
         window.removeEventListener("blur", hide);
         document.documentElement.removeEventListener("pointerleave", leave);
      };
   }, [options, lastMouse]);

   return <>
      {createPortal(<canvas ref={flight} className="bg-moving-logo" aria-hidden="true" hidden />, document.body)}
      {createPortal(
         <svg ref={border} className="bg-lens-border" aria-hidden="true" viewBox="0 0 100 100"
            fill="#aaa" fillOpacity=".1" stroke="#b6b6b6" strokeLinejoin="round">
            <path d="M50 0 100 50 50 100 0 50Z" />
            <path d="M50 0V100 M0 50 50 67.5 100 50" fill="none" />
         </svg>, document.body)}
      <div className="bg-lens" style={{ maskImage: `url("${src}")` }}>
         <canvas ref={model} className="bg-lens-model" aria-hidden="true" />
      </div>
      {failed && <p role="alert">No se pudo iniciar la lupa 3D.</p>}
   </>;
}

