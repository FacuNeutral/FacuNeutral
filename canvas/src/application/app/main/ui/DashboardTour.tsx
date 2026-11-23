import { useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Hand, PointerOff } from "lucide-react";
import { dashboardTour, tourTiming, type TourEvent } from "../config/dashboardTour";
import type { DashboardScenario } from "../config/dashboard";
import farmerHands from "@/assets/images/chat/farmer-guide-hands.webp";
import systemHands from "@/assets/images/chat/system-guide-hands.webp";
import "../styles/dashboard-tour.css";

type Point = { x: number; y: number };
type Pose = "point" | "press";
type Status = "playing" | "waiting" | "disabled" | "complete" | "unavailable";
const preferenceKey = "poultry-track:automatic-guide";
const sensorTargets = new Map([
   ["internet", "nav-settings"],
   ["supplies", "area-supplies"],
   ["weather", "area-storm"],
   ["air", "area-air-quality"],
   ["camera", "area-entities"],
]);
const sensorTravelMs = 150;
const sensorPressMs = 65;
const sensorResetDelayMs = 180;

interface Props {
   scenario: DashboardScenario;
   step: string;
   visible: boolean;
   scroll: RefObject<HTMLDivElement>;
   toggleHost: HTMLDivElement | null;
   readSceneSeconds?: () => number | undefined;
   readSceneEvent?: (event: TourEvent) => boolean | undefined;
}

const mix = (from: number, to: number, t: number) => from + (to - from) * t;
const ease = (t: number) => t * t * (3 - 2 * t);
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

function frameLoop(signal: AbortSignal, update: (now: number) => boolean) {
   return new Promise<boolean>(resolve => {
      if (signal.aborted) { resolve(false); return; }
      let frame: number;
      const finish = (done: boolean) => {
         cancelAnimationFrame(frame);
         signal.removeEventListener("abort", cancel);
         resolve(done);
      };
      const cancel = () => finish(false);
      const tick = (now: number) => {
         if (update(now)) finish(true);
         else frame = requestAnimationFrame(tick);
      };
      signal.addEventListener("abort", cancel, { once: true });
      frame = requestAnimationFrame(tick);
   });
}

export default function DashboardTour({ scenario, step, visible, scroll, toggleHost, readSceneSeconds, readSceneEvent }: Props) {
   const overlay = useRef<HTMLDivElement>(null);
   const hand = useRef<HTMLDivElement>(null);
   const outline = useRef<SVGGElement>(null);
   const stroke = useRef<SVGPathElement>(null);
   const trail = useRef<SVGPathElement>(null);
   const point = useRef<Point>(null);
   const guidedLocation = useRef<string>(null);
   const cursor = useRef<{ scenario: DashboardScenario; step: string; index: number }>(null);
   const operator = useRef({ until: 0, version: 0, pointers: new Set<number>() });
   const clock = useRef(readSceneSeconds);
   const events = useRef(readSceneEvent);
   const gradient = useId();
   const [enabled, setEnabled] = useState(() => {
      try { return localStorage.getItem(preferenceKey) !== "off"; }
      catch { return true; }
   });
   const [status, setStatus] = useState<Status>("playing");
   const plan = dashboardTour(scenario, step);
   const planned = !!plan;

   useLayoutEffect(() => {
      clock.current = readSceneSeconds;
      events.current = readSceneEvent;
   }, [readSceneSeconds, readSceneEvent]);

   useLayoutEffect(() => {
      if (!enabled || !visible || !planned) return;
      const plan = dashboardTour(scenario, step)!;
      const layer = overlay.current!;
      const pointer = hand.current!;
      const ring = outline.current!;
      const scroller = scroll.current!;
      const root = layer.parentElement!;
      const content = root.querySelector<HTMLElement>("[data-tour-page]")!;
      const navigation = root.querySelector<HTMLElement>("[data-tour-nav]")!;
      const abort = new AbortController();
      const { signal } = abort;
      const groups = new WeakMap<HTMLElement, HTMLElement[]>();
      const location = () => `${content.dataset.tourPage}/${content.dataset.tourArea ?? "-"}`;
      const manual = operator.current;
      const sensorIntroduction = scenario === "system" && step === "introduction";
      let sensorPreview: AbortController | undefined;
      let running = true;
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      function busy(now: number) {
         const focused = document.activeElement;
         return manual.pointers.size > 0 || now < manual.until || (root.contains(focused)
            && focused.matches('input:not([type=checkbox],[type=radio],[type=button]),textarea,select,[contenteditable=true]'));
      }

      async function waitForOperator() {
         if (signal.aborted) return false;
         if (busy(performance.now())) {
            setStatus("waiting");
            if (!await frameLoop(signal, now => !busy(now))) return false;
         }
         setStatus("playing");
         return true;
      }

      async function animate(duration: number, draw: (t: number) => void) {
         let start: number;
         let finished = false;
         const version = manual.version;
         await frameLoop(signal, now => {
            if (manual.version !== version || busy(now)) return true;
            start ??= now;
            const t = duration ? Math.min(1, (now - start) / duration) : 1;
            draw(t);
            finished = t === 1;
            return finished;
         });
         return finished && !signal.aborted;
      }

      function find(id: string) {
         const entries = [...root.querySelectorAll<HTMLElement>(`[data-tour-target~="${id}"]`)];
         if (entries.length) groups.set(entries[0], entries);
         return entries[0] ?? null;
      }

      function targetRect(target: HTMLElement) {
         const rects = (groups.get(target) ?? [target]).map(entry => entry.getBoundingClientRect());
         const left = Math.min(...rects.map(rect => rect.left)), top = Math.min(...rects.map(rect => rect.top));
         return new DOMRect(left, top, Math.max(...rects.map(rect => rect.right)) - left, Math.max(...rects.map(rect => rect.bottom)) - top);
      }

      function bounds(rect: DOMRect) {
         const viewport = layer.getBoundingClientRect();
         const sx = layer.clientWidth / viewport.width || 1;
         const sy = layer.clientHeight / viewport.height || 1;
         return { x: (rect.left - viewport.left) * sx, y: (rect.top - viewport.top) * sy, w: rect.width * sx, h: rect.height * sy };
      }

      function clip(target: HTMLElement, rect = targetRect(target)) {
         const view = layer.getBoundingClientRect();
         const area = scroller.contains(target) ? scroller.getBoundingClientRect() : view;
         const nav = navigation.getBoundingClientRect();
         const left = Math.max(rect.left, area.left, view.left);
         const top = Math.max(rect.top, area.top, view.top);
         const right = Math.min(rect.right, area.right, view.right);
         const bottom = Math.min(rect.bottom, area.bottom, view.bottom, scroller.contains(target) ? nav.top : Infinity);
         return bounds(new DOMRect(left, top, Math.max(0, right - left), Math.max(0, bottom - top)));
      }

      function paint(position: Point, pose: Pose) {
         point.current = position;
         pointer.dataset.pose = pose;
         pointer.style.transform = `translate3d(${position.x}px, ${position.y}px, 0)`;
         layer.dataset.active = "true";
      }

      function circleGeometry(target: HTMLElement) {
         const { x, y, w, h } = clip(target);
         const left = Math.max(4, x - 9), top = Math.max(4, y - 10);
         const right = Math.min(layer.clientWidth - 4, x + w + 9), bottom = Math.min(layer.clientHeight - 4, y + h + 10);
         const radius = Math.min(28, (right - left) / 3, (bottom - top) / 3);
         const horizontal = right - left - radius * 2, vertical = bottom - top - radius * 2;
         const arc = Math.PI * radius / 2;
         const lengths = [horizontal, arc, vertical, arc, horizontal, arc, vertical, arc];
         const total = lengths.reduce((sum, length) => sum + length, 0);
         return (t: number) => {
            let distance = (t % 1) * total, segment = 0;
            while (segment < 7 && distance > lengths[segment]) distance -= lengths[segment++];
            if (segment === 0) return { x: left + radius + distance, y: top };
            if (segment === 2) return { x: right, y: top + radius + distance };
            if (segment === 4) return { x: right - radius - distance, y: bottom };
            if (segment === 6) return { x: left, y: bottom - radius - distance };
            const quadrant = (segment - 1) / 2, angle = -Math.PI / 2 + quadrant * Math.PI / 2 + distance / radius;
            const cx = quadrant < 2 ? right - radius : left + radius;
            const cy = quadrant === 0 || quadrant === 3 ? top + radius : bottom - radius;
            return { x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius };
         };
      }

      function center(target: HTMLElement) {
         const { x, y, w, h } = clip(target);
         return { x: x + w / 2, y: y + h / 2 };
      }

      function travel(destination: () => Point, duration: number, seed: string) {
         const from = point.current ?? { x: 22, y: layer.clientHeight * .68 };
         const variation = [...seed].reduce((hash, char) => Math.imul(hash, 31) + char.charCodeAt(0) | 0, 0);
         const direction = variation % 2 ? 1 : -1;
         return animate(reduced ? 0 : duration, t => {
            const to = destination();
            const dx = to.x - from.x, dy = to.y - from.y;
            const length = Math.hypot(dx, dy);
            const arc = direction * Math.min(43, length * (.12 + Math.abs(variation % 7) * .015));
            const drift = length ? Math.sin(Math.PI * t) * arc / length : 0;
            paint({ x: mix(from.x, to.x, ease(t)) - dy * drift, y: mix(from.y, to.y, ease(t)) + dx * drift }, "point");
         });
      }

      async function reveal(target: HTMLElement) {
         if (!scroller.contains(target)) return true;
         const from = scroller.scrollTop;
         const area = bounds(scroller.getBoundingClientRect());
         const usable = Math.min(area.h, bounds(navigation.getBoundingClientRect()).y - area.y);
         const margin = 22;
         const { y, h } = bounds(targetRect(target));
         if (y >= area.y + margin && y + h <= area.y + usable - margin) return true;
         const scrollToTarget = () => {
            const { y, h } = bounds(targetRect(target));
            const area = bounds(scroller.getBoundingClientRect());
            const usable = Math.min(area.h, bounds(navigation.getBoundingClientRect()).y - area.y);
            const centerOffset = Math.max(margin, (usable - h) / 2);
            return clamp(scroller.scrollTop + y - area.y - centerOffset, 0, scroller.scrollHeight - scroller.clientHeight);
         };
         const to = scrollToTarget();
         if (Math.abs(to - from) < 1) return true;
         const dragX = area.x + area.w - 24;
         const dragY = area.y + usable * (to > from ? .7 : .28);
         if (!await travel(() => ({ x: dragX, y: dragY }), tourTiming.entryMs, "scroll")) return false;
         return animate(reduced ? 0 : tourTiming.scrollMs, t => {
            scroller.scrollTop = mix(from, scrollToTarget(), ease(t));
            paint({ x: dragX - Math.sin(t * Math.PI) * 12, y: dragY - Math.sign(to - from) * usable * .37 * ease(t) }, "point");
         });
      }

      let lastRing = "";
      let ringLength = 0;
      let activeRing: symbol | undefined;
      function drawRing(target: HTMLElement, turns: number, moveHand: boolean) {
         const follow = circleGeometry(target);
         const start = follow(0), end = follow(.35);
         const geometry = [start.x, start.y, end.x, end.y].map(value => value.toFixed(1)).join(" ");
         if (geometry !== lastRing) {
            const d = Array.from({ length: 256 }, (_, i) => {
               const { x, y } = follow(i / 256);
               return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
            }).join(" ") + " Z";
            stroke.current!.setAttribute("d", d);
            trail.current!.setAttribute("d", d);
            ringLength = stroke.current!.getTotalLength();
            lastRing = geometry;
         }
         const drawn = Math.min(1, turns);
         const progress = turns % 1;
         const tail = Math.min(.16, turns);
         stroke.current!.setAttribute("stroke-dashoffset", String(1 - drawn));
         trail.current!.setAttribute("stroke-dasharray", `${tail} ${1 - tail}`);
         trail.current!.setAttribute("stroke-dashoffset", String(tail - progress));
         ring.style.opacity = "1";
         if (moveHand) paint(stroke.current!.getPointAtLength(ringLength * drawn), "point");
      }

      function hideRing() {
         activeRing = undefined;
         ring.style.opacity = "0";
      }

      function showRing(target: HTMLElement) {
         const id = Symbol();
         activeRing = id;
         const duration = reduced ? 0 : tourTiming.circleMs;
         drawRing(target, duration ? 0 : 1, true);
         const start = performance.now();
         const expiresAt = start + duration + tourTiming.circleLingerMs;
         let tracing = true;
         void frameLoop(signal, now => {
            if (activeRing !== id) return true;
            if (!target.isConnected || busy(now) || now >= expiresAt) { hideRing(); return true; }
            if (duration) {
               const turns = Math.max(0, now - start) / duration;
               drawRing(target, turns, tracing);
               tracing = turns < 1;
            }
            return false;
         });
         return duration;
      }

      function activate(target: HTMLElement) {
         if (!(target instanceof HTMLButtonElement || target instanceof HTMLInputElement) || !target.isConnected || target.disabled || target.dataset.tourClick !== "true") return false;
         root.dataset.tourActing = "true";
         try { target.click(); } finally { delete root.dataset.tourActing; }
         return true;
      }

      function sensorPoint(target: HTMLElement) {
         const icon = target.querySelector("svg");
         if (!icon) return center(target);
         const { x, y, w, h } = bounds(icon.getBoundingClientRect());
         return { x: x + w / 2, y: y + h / 2 + (navigation.contains(target) ? -10 : 12) };
      }

      function clearCue(keepRing = false) {
         if (!keepRing) hideRing();
         delete root.dataset.tourCue;
         delete root.dataset.tourCueIndex;
      }

      const operatorInput = (event: Event) => {
         if (!event.isTrusted || (event.target instanceof Element && event.target.closest("[data-tour-toggle]"))) return;
         if (scenario === "system" && step === "running" && event.target instanceof Element && event.target.closest("button,input,select,textarea")) {
            abort.abort(); clearCue(); setStatus("disabled"); return;
         }
         if (event.type === "pointerdown") manual.pointers.add((event as PointerEvent).pointerId);
         manual.until = performance.now() + tourTiming.operatorIdleMs;
         manual.version++;
         clearCue();
         if (sensorIntroduction) {
            abort.abort();
            sensorPreview?.abort();
            sensorPreview = undefined;
            pointer.dataset.pose = "point";
            running = false;
            setStatus("waiting");
            return;
         }
         if (running) setStatus("waiting");
      };
      const releasePointer = (event: PointerEvent) => {
         if (manual.pointers.delete(event.pointerId)) manual.until = performance.now() + tourTiming.operatorIdleMs;
      };
      const releaseAll = () => manual.pointers.clear();
      const inputs = ["pointerdown", "wheel", "keydown", "click"] as const;
      inputs.forEach(event => root.addEventListener(event, operatorInput, { capture: true, passive: true }));
      window.addEventListener("pointerup", releasePointer, true);
      window.addEventListener("pointercancel", releasePointer, true);
      window.addEventListener("blur", releaseAll);

      async function waitForTarget(id: string) {
         let target: HTMLElement | null;
         let start: number;
         await frameLoop(signal, now => {
            start ??= now;
            const entry = find(id);
            if (entry?.getBoundingClientRect().width) { target = entry; return true; }
            return now - start > 1600;
         });
         return target;
      }

      async function followRoute(ids: readonly string[]) {
         for (const id of ids) {
            if (busy(performance.now()) || signal.aborted) return false;
            if (id.startsWith("area-") && !find(id)) {
               const home = find("nav-overview");
               if (!home || !activate(home)) return false;
            }
            const target = await waitForTarget(id);
            if (!target || signal.aborted || busy(performance.now())) return false;
            const selected = id === "nav-overview" ? location() === "overview/system"
               : target.matches('[aria-current="page"],[aria-pressed="true"],[aria-expanded="true"]');
            if (selected) continue;
            if (!activate(target) || !await frameLoop(signal, () => true)) return false;
            guidedLocation.current = location();
         }
         return true;
      }

      async function play(): Promise<Status> {
         if (!await frameLoop(signal, () => layer.clientWidth > 0 && !layer.closest("[inert], [hidden]"))) return "disabled";
         const started = performance.now();
         const previous = cursor.current;
         const newScene = previous?.scenario !== scenario;
         const newStage = newScene || previous.step !== step;
         const session = newStage ? { scenario, step, index: 0 } : previous;
         if (point.current) paint(point.current, pointer.dataset.pose as Pose);
         if (!await waitForOperator()) return "disabled";
         const leftGuide = guidedLocation.current !== null && guidedLocation.current !== location();
         if (newScene || (newStage && leftGuide)) {
            const home = find("nav-overview");
            if (!home || !activate(home) || !await frameLoop(signal, () => true)) return "unavailable";
            guidedLocation.current = location();
            const start = await waitForTarget(plan.start);
            if (!start) return "unavailable";
            await travel(() => center(start), tourTiming.entryMs, plan.start);
         }
         cursor.current = session;
         guidedLocation.current ??= location();
         while (session.index < plan.cues.length) {
            const index = session.index;
            const cue = plan.cues[index];
            const { at, when } = cue;
            if ((at !== undefined || when) && !await frameLoop(signal, now => {
               const occurred = when ? events.current?.(when) : undefined;
               return occurred ?? ((clock.current?.() ?? (now - started) / 1000) >= (at ?? 0));
            })) return "disabled";
            if (!await waitForOperator()) return "disabled";
            hideRing();
            if (!await followRoute(cue.via ?? [])) {
               if (signal.aborted) return "disabled";
               if (busy(performance.now())) continue;
               console.warn(`App tour: ${scenario}/${step} could not restore the route to "${cue.target}".`);
               return "unavailable";
            }
            const target = await waitForTarget(cue.target);
            if (signal.aborted) return "disabled";
            if (busy(performance.now())) continue;
            if (!target) { console.warn(`App tour: ${scenario}/${step} target "${cue.target}" is missing or ambiguous.`); return "unavailable"; }
            guidedLocation.current = location();
            root.dataset.tourCue = cue.target;
            root.dataset.tourCueIndex = String(index);
            if (!await reveal(target)) continue;
            const destination = () => cue.kind === "circle" ? circleGeometry(target)(0) : center(target);
            if (!await travel(destination, cue.moveMs ?? tourTiming.moveMs, `${scenario}:${step}:${index}`)) continue;
            if (cue.kind === "circle") {
               const duration = showRing(target);
               if (!await animate(duration + (cue.holdMs ?? tourTiming.holdMs), () => {})) continue;
               session.index++;
            } else if (cue.kind === "type") {
               const input = target.querySelector("input");
               if (!input) return "unavailable";
               const write = (text: string) => {
                  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
                  input.dispatchEvent(new Event("input", { bubbles: true }));
               };
               const text = cue.text ?? "";
               if (!await animate(2000, t => write(text.slice(0, Math.floor(t * text.length))))) continue;
               if (!await animate(1500, () => {})) continue;
               if (!await animate(750, t => write(text.slice(0, Math.ceil((1 - t) * text.length))))) continue;
               session.index++;
            } else {
               if (!await animate(tourTiming.pressMs, () => paint(center(target), "press"))) continue;
               if (cue.kind === "click" && !target.matches('[aria-expanded="true"]') && !activate(target)) return "unavailable";
               if (cue.kind === "set") {
                  const checked = target instanceof HTMLInputElement ? target.checked : target.getAttribute("aria-pressed") === "true";
                  if (checked !== cue.checked && !activate(target)) return "unavailable";
               }
               session.index++;
               if (!await frameLoop(signal, () => true)) return "disabled";
               if (!busy(performance.now())) guidedLocation.current = location();
               paint(point.current!, "point");
               await animate(cue.holdMs ?? tourTiming.holdMs * .65, () => {});
            }
         }
         return "complete";
      }

      async function previewSensor(id: string, previewSignal: AbortSignal) {
         if (!await frameLoop(previewSignal, now => !busy(now))) return;
         if (id.startsWith("area-") && !find(id)) {
            const home = find("nav-overview");
            if (!home || !activate(home) || !await frameLoop(previewSignal, () => true)) return;
         }
         const target = find(id);
         if (!target) return;
         if (scroller.contains(target)) scroller.scrollTop = 0;
         const from = point.current ?? { x: 22, y: layer.clientHeight * .68 };
         const moveMs = reduced ? 0 : sensorTravelMs;
         const pressMs = reduced ? 0 : sensorPressMs;
         const version = manual.version;
         pointer.dataset.approach = navigation.contains(target) ? "above" : "below";
         setStatus("playing");
         let start: number;
         let pressStart: number;
         let pressed = false;
         await frameLoop(previewSignal, now => {
            if (!target.isConnected || version !== manual.version || busy(now)) return true;
            start ??= now;
            const elapsed = now - start;
            const to = sensorPoint(target);
            if (elapsed < moveMs) {
               const t = ease(elapsed / moveMs);
               paint({ x: mix(from.x, to.x, t), y: mix(from.y, to.y, t) }, "point");
               return false;
            }
            pressStart ??= now;
            const heldFor = now - pressStart;
            const released = heldFor >= pressMs * 2;
            paint(to, released ? "point" : "press");
            if (!pressed && heldFor >= pressMs) {
               pressed = true;
               if (!target.matches('[aria-current="page"], [aria-pressed="true"]') && activate(target)) {
                  requestAnimationFrame(() => {
                     if (!previewSignal.aborted && version === manual.version) guidedLocation.current = location();
                  });
               }
            }
            return released;
         });
         if (previewSignal.aborted) return;
         pointer.dataset.pose = "point";
         if (!pressed || version !== manual.version) return;
         const observer = new ResizeObserver(() => {
            if (target.isConnected && version === manual.version) paint(sensorPoint(target), "point");
         });
         observer.observe(layer);
         previewSignal.addEventListener("abort", () => observer.disconnect(), { once: true });
      }

      async function resetSensorView(previewSignal: AbortSignal) {
         const deadline = performance.now() + sensorResetDelayMs;
         if (!await frameLoop(previewSignal, now => now >= deadline && !busy(now))) return;
         if (location() !== "overview/system") {
            const home = find("nav-overview");
            if (!home || !activate(home) || !await frameLoop(previewSignal, () => true)) return;
         }
         scroller.scrollTop = 0;
         guidedLocation.current = location();
      }

      const sensorHover = (event: Event) => {
         if (!(event instanceof CustomEvent) || !sensorIntroduction) return;
         if (event.detail === null) {
            if (!sensorPreview) return;
            sensorPreview.abort();
            sensorPreview = new AbortController();
            pointer.dataset.pose = "point";
            setStatus("complete");
            void resetSensorView(sensorPreview.signal);
            return;
         }
         const target = sensorTargets.get(event.detail);
         if (!target) return;
         abort.abort();
         running = false;
         clearCue();
         sensorPreview?.abort();
         sensorPreview = new AbortController();
         void previewSensor(target, sensorPreview.signal);
      };
      window.addEventListener("farm-sensor-hover", sensorHover);
      setStatus("playing");
      void play().then(result => {
         if (signal.aborted) return;
         running = false;
         clearCue(result === "complete");
         if (result === "unavailable") layer.dataset.active = "false";
         setStatus(result);
      });

      return () => {
         abort.abort();
         sensorPreview?.abort();
         if (sensorPreview) pointer.dataset.pose = "point";
         delete pointer.dataset.approach;
         window.removeEventListener("farm-sensor-hover", sensorHover);
         inputs.forEach(event => root.removeEventListener(event, operatorInput, true));
         window.removeEventListener("pointerup", releasePointer, true);
         window.removeEventListener("pointercancel", releasePointer, true);
         window.removeEventListener("blur", releaseAll);
         manual.pointers.clear();
         clearCue();
      };
   }, [scenario, step, planned, enabled, visible, scroll]);

   if (!planned) return null;
   const handVariant = scenario === "system" ? "system" : "farmer";
   const hands = handVariant === "system" ? systemHands : farmerHands;
   const label = enabled ? "Desactivar guía automática" : "Activar guía automática";
   return <>
      {toggleHost && createPortal(<button type="button" data-tour-toggle className="farm-tour-toggle" title={label}
         aria-label="Guía automática" aria-pressed={enabled} onClick={() => {
            try { localStorage.setItem(preferenceKey, enabled ? "off" : "on"); } catch { /* Preferences are optional. */ }
            setEnabled(!enabled);
         }}>{enabled ? <Hand size={16} /> : <PointerOff size={16} />}</button>, toggleHost)}
      <div className="farm-tour-overlay" ref={overlay} aria-hidden="true" data-active={visible && enabled ? undefined : "false"}
         data-status={enabled ? status : "disabled"} data-tour-stage={`${scenario}/${step}`}>
         <svg className="farm-tour-ink">
            <defs><linearGradient id={gradient} x2="100%" y2="65%"><stop stopColor="var(--farm-logo-mint)" /><stop offset=".55" stopColor="#82e798" /><stop offset="1" stopColor="var(--farm-logo-lime)" /></linearGradient></defs>
            <g ref={outline}><path ref={stroke} pathLength="1" stroke={`url(#${gradient})`} strokeDasharray="1 1" /><path className="farm-tour-trail" ref={trail} pathLength="1" /></g>
         </svg>
         <div className="farm-tour-hand" data-variant={handVariant} ref={hand}>
            {(["point", "press"] as const).map(pose => <span key={pose} data-pose={pose}><img src={hands} alt="" /></span>)}
         </div>
      </div>
   </>;
}
