import { setFlightPath } from "./binaryFlight";
import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { paintLogo, paintTextCursor } from "./portraitLogo";
import type { Settings } from "./particles";
import { views } from "./poses";
import type { Preferences } from "./useLabPreferences";

type Lens = Preferences["lens"];

function controlOutline(element: Element) {
   // Skip transparent wrappers around labels and icons.
   for (let node: Element | null = element; node; node = node.parentElement) {
      const rgb = getComputedStyle(node).backgroundColor.match(/^rgba?\((.+)\)$/);
      if (!rgb) continue;
      const [r, g, b, alpha = 1] = rgb[1].split(",").map(Number);
      if (alpha < .5) continue;
      return (.2126 * r + .7152 * g + .0722 * b) * alpha > 145 ? "#111318" : "#fff";
   }
   return "#fff";
}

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
      const textCursorColor = getComputedStyle(stage).getPropertyValue("--mint").trim();
      const points = Array.from(stage.querySelectorAll<HTMLButtonElement>(".bg-portrait-labels button"));
      const finePointer = matchMedia("(any-pointer: fine)");
      const badge = stage.querySelector<HTMLElement>(".bg-name small");
      const local = stage.hasAttribute("data-local-lens");
      const icon = local ? null : document.querySelector<SVGSVGElement>(".canvas-project-parent .canvas-portfolio-icon");
      const brand = document.querySelector(".canvas-site-brand .canvas-signature-logo");
      const logo = flight.current!;
      const outline = border.current!;
      const context = logo.getContext("2d")!;
      const reduced = matchMedia("(prefers-reduced-motion: reduce)");
      const { radiusPx, feather, wave } = options;
      const scale = 1.56;
      const radius = radiusPx * .6 * scale;
      const inset = radius * 2 * (1 - feather / 200) - 6 * scale;
      outline.style.width = outline.style.height = inset + "px";
      portrait.style.setProperty("--lens-soft", feather / 4 + "%");
      let x = 0, y = 0, known = false, frame = 0, held = false, visible = false, overPoint = false;
      let pressedAt = -Infinity, releasedAt = -Infinity;
      let diameter = 0, ratio = 1, canvasSize = 0;
      let control: Element | null = null;
      let transition = 0, lensProgress = 0;
      let startedAt = -Infinity, startGray = 0, startLens = 0;
      let angle = 0, startAngle = 0, endAngle = 0;
      let wasInside = false, wasGray = false;
      let overText = false, wasText = false, startText = 0, textProgress = 0;
      const textCycleMs = 3000;
      const idleTurnMs = 45000;
      const textSpinMs = 220;
      const transitionMs = 280;
      const vibrationMs = 140;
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
            syncSidebar();
            requestPaint();
         });
      }

      function resize() {
         diameter = 2 * (icon?.getBoundingClientRect().width || Number(icon?.getAttribute("width")) || 20.9);
         ratio = Math.min(2, devicePixelRatio);
         canvasSize = Math.max(diameter * 2.2, inset) + 4;
         logo.width = logo.height = Math.ceil(canvasSize * ratio);
         logo.style.width = logo.style.height = canvasSize + "px";
         requestPaint();
      }

      function emissionJitter(now: number, sending: boolean) {
         if (!sending || reduced.matches) return [0, 0];
         requestPaint();
         return [2 * Math.sin(now * .13), 1.6 * Math.cos(now * .17)];
      }

      function solid(now: number, px: number, py: number, size = diameter) {
         const half = canvasSize / 2;
         logo.style.translate = `${px - half}px ${py - half}px`;
         logo.hidden = false;
         context.clearRect(0, 0, logo.width, logo.height);
         context.save();
         context.translate(logo.width / 2, logo.height / 2);
         context.scale(ratio, ratio);
         context.rotate(angle);
         if (textProgress < 1) paintLogo(context, reduced.matches ? 0 : now, transition, size / 2,
            control ? controlOutline(control) : null, 1 - textProgress);
         if (textProgress > 0) paintTextCursor(context, diameter * (.5 + .5 * textProgress), textProgress, textCursorColor);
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
         logo.style.opacity = onSidebar ? "0" : ".8";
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
         if (!inside && !control && !overText && visible && ready.current && mask && localX >= 0 && localY >= 0 && localX < rect.width && localY < rect.height) {
            const col = Math.floor(localX * mask.width / rect.width);
            const row = Math.floor(localY * mask.height / rect.height);
            inside = mask.data[(row * mask.width + col) * 4 + 3] >= 128;
         }
         // Color and lens size can reverse independently when crossing a control.
         const gray = visible && (!!control || inside);
         const text = visible && overText;
         const changed = inside !== wasInside || gray !== wasGray || text !== wasText;
         const instant = reduced.matches || !visible || touch || !finePointer.matches;
         if (changed) {
            startedAt = now;
            startGray = transition;
            startLens = lensProgress;
            startText = textProgress;
            startAngle = angle;
            const forward = inside || (gray && !wasGray) || (text && !wasGray);
            const turn = 2 * Math.PI;
            endAngle = (forward ? Math.floor(angle / turn) + 1 : Math.ceil(angle / turn) - 1) * turn;
            wasInside = inside;
            wasGray = gray;
            wasText = text;
         }
         if (instant) startedAt = -Infinity;
         const elapsed = Math.max(0, now - startedAt);
         const duration = text ? textSpinMs : transitionMs;
         const t = Math.min(1, elapsed / duration);
         angle = t === 1 ? 0 : startAngle + (endAngle - startAngle) * ease(t);
         transition = startGray + (Number(gray) - startGray) * t;
         lensProgress = startLens + (Number(inside) - startLens) * t;
         textProgress = startText + (Number(text) - startText) * ease(t);
         const spinning = text && !instant && Number.isFinite(elapsed);
         const phase = spinning ? elapsed % textCycleMs : elapsed;
         if (spinning && t === 1) {
            // Accumulate only idle time so each fast turn starts at the current orientation.
            const cycles = Math.floor(elapsed / textCycleMs);
            const idle = cycles * (textCycleMs - textSpinMs) + Math.max(0, phase - textSpinMs);
            const spin = ease(Math.min(1, phase / textSpinMs));
            angle = 2 * Math.PI * ((idle / idleTurnMs + spin) % 1);
         }
         const tail = Math.max(0, Math.min(1, (phase - duration) / vibrationMs));
         if (spinning || tail < 1) requestPaint();
         const growth = ease(Math.max(0, lensProgress * 2 - 1));
         const size = diameter + (inset - diameter) * growth;
         const stream = visible && stage.querySelector(".bg-portrait-labels [data-target] .bg-point-stream");
         const [streamX, streamY] = emissionJitter(now, !!stream && stream.getClientRects().length > 0);
         const dx = streamX + 2.5 * (1 - tail) * Math.sin(tail * 6 * Math.PI);
         const dy = streamY + 1.5 * (1 - tail) * Math.sin(tail * 4 * Math.PI);
         const showLogo = visible && (!inside || lensProgress < 1) && finePointer.matches && !touch;
         logo.style.opacity = showLogo ? String(.8 + .1 * textProgress) : "0";
         if (showLogo) solid(now, x + dx, y + dy, size);
         if (!inside || !growth) {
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
            let nearest = size / 2 + pointRadius;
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
         const reveal = radius * growth;
         portrait.style.setProperty("--lens-angle", angle + "rad");
         portrait.style.setProperty("--lens-size", `${reveal * 2}px ${reveal * 2}px`);
         portrait.style.setProperty("--lens-position", `${cx - reveal}px ${cy - reveal}px`);
         outline.style.translate = `${x + jitterX - inset / 2}px ${y + jitterY - inset / 2}px`;
         outline.style.opacity = lensProgress === 1 ? ".8" : "0";
         portrait.dataset.lens = "true";
         if (wave && !reduced.matches && (strength || held)) requestPaint();
      }
      function requestPaint() {
         if (!frame) frame = requestAnimationFrame(paint);
      }
      function refreshContrast(event: TransitionEvent) {
         if (event.propertyName === "background-color" && control && event.target instanceof Element && event.target.contains(control)) {
            requestPaint();
         }
      }
      let onSidebar = false;
      function syncSidebar() {
         icon?.toggleAttribute("data-away", finePointer.matches && !onSidebar && stage.dataset.launch !== "waiting");
         logo.toggleAttribute("data-sidebar", onSidebar);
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
         // Keep tracking the element under the pointer during drag capture.
         known = true;
         touch = event.pointerType === "touch";
         x = event.clientX;
         y = event.clientY;
         hitTest();
      }
      function hitTest() {
         if (!known) return;
         const hit = document.elementFromPoint(x, y);
         if (local && !stage.contains(hit)) return hide();
         const sidebar = !!hit?.closest(".canvas-project-nav, .portfolio-whatsapp");
         if (sidebar !== onSidebar) {
            onSidebar = sidebar;
            syncSidebar();
         }
         if (sidebar) {
            if (visible || held) hide();
            return;
         }
         overPoint = !!hit?.closest(".bg-portrait-labels button");
         if (!hit || hit.closest('input, textarea, [contenteditable=true], [role=searchbox]')) return hide();
         const interactive = !overPoint && !!hit.closest(
            "header, nav, aside, a, button, select, summary, [role=button], .bg-featured, .bg-actions, .canvas-site-search, .bg-tools"
         );
         if (!stage.contains(hit) && !interactive) return hide();
         control = interactive ? hit : null;
         overText = !interactive && !!hit.closest(".bg-intro :is(h1, h2, small, p), .bg-name :is(h1, h2, small)");
         visible = true;
         if (!control && !stage.dataset.launch && finePointer.matches && !touch) {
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
      syncSidebar();
      window.addEventListener("resize", resize);
      window.addEventListener("resize", hitTest);
      window.addEventListener("scroll", hitTest, true);
      window.addEventListener("transitionend", refreshContrast);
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
         window.removeEventListener("transitionend", refreshContrast);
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

