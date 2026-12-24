import { setFlightPath } from "./binaryFlight";
import { colors as diamondColors } from "./diamond";
import hand from "../assets/images/signature-writing-hand.webp";
import SakuraScene from "./SakuraScene";
import { PortraitLens, LensControls } from "./PortraitLens";
import { type RefObject, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { PortraitDrawing, TintedPose } from "./PortraitDrawing";
import { ArrowDown, ArrowDownRight, ArrowUpRight, Play, SlidersHorizontal, X } from "lucide-react";
import ActionArt from "./ActionArt";
import FeaturedProjects from "./FeaturedProjects";
import poster from "../assets/images/portfolio-covers/facundo-interview.png";
import presentation from "../assets/office-intro.webm";
import { Link, useLocation } from "react-router-dom";
import { allViews, illustrations, models, orientations, poseImage, views } from "./poses";
import { useDisplayPose, type Pose } from "./useDisplayPose";
import type { Settings } from "./particles";
import { defaults, originalGreen, type Preferences, sceneryDefaults, useLabPreferences } from "./useLabPreferences";
import "./background.css";

const profile = Math.PI / 2;
const clamp = (value: number) => Math.max(-1, Math.min(1, value));
const maxPitch = Math.PI / 16;

type PortraitProps = {
   showcase: boolean;
   variant: Preferences["subject"] | "mixed";
   lens: Preferences["lens"];
   accentTint: string;
   dotColor: string;
   glitchSeconds: number;
   fusion: boolean;
   introSeconds: number;
   showBack: boolean;
   settings: Settings;
   progress: number;
   onRotate: (pose: Pose) => void;
   seek: (fraction: number) => void;
};

function PortraitGlitch({ src, seconds, preview, tint }: { tint: string; src: string; seconds: number; preview?: RefObject<HTMLCanvasElement | null> }) {
   const [visible, setVisible] = useState(() => !matchMedia("(prefers-reduced-motion: reduce)").matches);
   const [alternate, setAlternate] = useState(false);
   useEffect(() => {
      const reduced = matchMedia("(prefers-reduced-motion: reduce)");
      const burst = () => {
         if (!document.hidden && !reduced.matches) setVisible(true);
      };
      const timer = window.setInterval(burst, seconds * 1000);
      return () => window.clearInterval(timer);
   }, [seconds]);

   if (!visible) return null;
   const image = `url("${src}")`;
   return <span className="bg-glitch" data-alternate={alternate} aria-hidden="true" onAnimationEnd={event => {
      if (event.animationName !== "bg-glitch-burst") return;
      setVisible(false);
      setAlternate(current => !current);
   }}>
      {preview ? <canvas className="bg-glitch-slices" ref={preview} /> : <>
         {tint === originalGreen ? <span className="bg-glitch-slices" style={{ backgroundImage: image }} />
            : <TintedPose className="bg-glitch-slices" src={src} tint={tint} />}
         <span className="bg-glitch-lines" style={{ maskImage: image }} />
      </>}
   </span>;
}

function getView(yaw: number) {
   const quarter = yaw / profile;
   const nearest = Math.round(quarter);
   const distance = Math.min(1, Math.abs(quarter - nearest) / .42);
   return {
      index: ((nearest % 4) + 4) % 4,
      blend: distance * distance * (3 - 2 * distance),
   };
}

function useBlink(enabled: boolean, firstDelay: number) {
   const [closed, setClosed] = useState(false);
   useEffect(() => {
      if (!enabled) return;
      const reduced = matchMedia("(prefers-reduced-motion: reduce)");
      let timer: number;
      function schedule(delay = 2600 + Math.random() * 2600) {
         timer = window.setTimeout(() => {
            setClosed(true);
            timer = window.setTimeout(() => {
               setClosed(false);
               schedule();
            }, 140);
         }, delay);
      }
      function restart() {
         window.clearTimeout(timer);
         setClosed(false);
         if (!document.hidden && !reduced.matches) schedule();
      }
      if (!document.hidden && !reduced.matches) schedule(firstDelay);
      document.addEventListener("visibilitychange", restart);
      reduced.addEventListener("change", restart);
      return () => {
         window.clearTimeout(timer);
         document.removeEventListener("visibilitychange", restart);
         reduced.removeEventListener("change", restart);
      };
   }, [enabled, firstDelay]);
   return enabled && closed;
}

function Portrait({ showcase, variant, lens, accentTint, dotColor, glitchSeconds, fusion, introSeconds, showBack, settings, progress, onRotate, seek }: PortraitProps) {
   const solid = variant === "solid";
   const isolated3D = solid || variant === "model";
   const illustration = !isolated3D && variant !== "mixed";
   const all = variant === "all";
   const [drawing, setDrawing] = useState(() => all && introSeconds > 0 && !matchMedia("(prefers-reduced-motion: reduce)").matches);
   const [ready, setReady] = useState(!drawing);
   const startDrawing = useCallback(() => setReady(true), []);
   const outgoingTint = useRef<HTMLCanvasElement>(null);
   const savePreviousPose = useCallback((target: HTMLCanvasElement) => {
      const previous = outgoingTint.current;
      if (!previous) return;
      previous.width = target.width;
      previous.height = target.height;
      previous.getContext("2d")!.drawImage(target, 0, 0);
   }, []);
   const glitchPreview = useRef<HTMLCanvasElement>(null);
   const [firstBlink] = useState(drawing && !fusion ? introSeconds * 120 : 90);
   const finishDrawing = useCallback(() => setDrawing(false), []);
   const followNavbar = !illustration || (all && showBack);
   const [pressed, setPressed] = useState(false);
   const container = useRef<HTMLDivElement>(null);
   const drag = useRef<(Pose & { x: number; y: number; id: number; progress: number }) | null>(null);
   const approach = useRef(0);
   const lastMouse = useRef<PointerEvent | null>(null);
   const pose = useDisplayPose(drawing ? { yaw: 0, pitch: 0 } : settings);
   const view = getView(pose.yaw);
   const tilt = clamp(pose.pitch / maxPitch);
   const direction = orientations[view.index];
   const orientation = illustration && !all ? variant : all && !showBack && direction === "back" ? "front" : direction;
   const blink = useBlink(!isolated3D && ready && orientation !== "back" && progress < 1, firstBlink);
   const tinted = all && accentTint !== originalGreen;
   const base = poseImage(orientation, tilt);
   const active = pressed || blink ? poseImage(orientation, tilt, true) : base;
   // Pass through particles between adjacent illustrated head poses.
   const profileView = orientation === "left" || orientation === "right";
   const pitchBlend = profileView ? Math.max(0, 1 - Math.abs(Math.abs(tilt) - .5) / .23) : 0;
   const effect = isolated3D ? 1 : 1 - (1 - progress) * (1 - view.blend) * (1 - pitchBlend);
   const canvas = useRef<HTMLCanvasElement>(null);
   const images = useRef<(HTMLImageElement | null)[]>([]);
   const [render, setRender] = useState<(settings: Settings) => void>();
   const [failed, setFailed] = useState(false);
   const dots = useRef<HTMLSpanElement>(null);
   const previous = useRef({ active, orientation, base });

   useLayoutEffect(() => {
      const last = previous.current;
      previous.current = { active, orientation, base };
      if (!all || !dots.current || (last.base === base && orientation !== "back") || last.active === active || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      const tiltOnly = last.orientation === orientation;
      dots.current.dataset.head = String(tiltOnly);
      const duration = tiltOnly ? 70 : 155;
      const outgoing = tinted ? outgoingTint.current : images.current[allViews.indexOf(last.active)];
      const fade = outgoing?.animate([{ opacity: 1, zIndex: 1 }, { opacity: 0, zIndex: 1 }],
         { duration, easing: "ease-out" });
      const pulse = dots.current.animate([
         { opacity: 0, transform: "translateY(2px)" },
         { opacity: tiltOnly ? .42 : .8, offset: .3 },
         { opacity: 0, transform: tiltOnly ? "translateY(-2px)" : "translateY(-8px)" },
      ], { duration });
      return () => {
         fade?.cancel();
         pulse.cancel();
      };
   }, [active, base, orientation, all, tinted]);

   useEffect(() => {
      if (illustration) return;
      const controller = new AbortController();
      const sources = images.current.slice(0, 4).map(image => image!);
      const target = canvas.current!;
      Promise.all([import("./particles"), Promise.all(sources.map(image => image.decode()))])
         .then(([module]) => module.createPortrait(target, sources, controller.signal, solid))
         .then(draw => setRender(() => draw))
         .catch(error => {
            if (!controller.signal.aborted) {
               console.error(error);
               setFailed(true);
            }
         });
      return () => controller.abort();
   }, [illustration, solid]);

   useLayoutEffect(() => render?.({ ...settings, ...pose }), [render, settings, pose]);

   useEffect(() => {

      const navbar = followNavbar ? document.querySelector(".portfolio-section-nav") : null;
      const portrait = container.current!;
      function followMouse(event: PointerEvent) {
         if (event.pointerType !== "mouse") return;
         lastMouse.current = event;
         const bounds = portrait.getBoundingClientRect();
         const nav = navbar?.getBoundingClientRect();
         const { clientX: x, clientY: y } = event;
         const distance = nav?.width ? Math.hypot(
            Math.max(nav.left - x, 0, x - nav.right),
            Math.max(nav.top - y, 0, y - nav.bottom),
         ) : Infinity;
         const near = Math.min(1, Math.max(0, (72 - distance) / 60));
         // Use both viewport edges as limits, even over the surrounding cards.
         const center = bounds.left + bounds.width / 2;
         const reach = x < center ? center : window.innerWidth - center;
         const horizontal = clamp((x - center) / Math.max(1, reach));
         const vertical = clamp(2 * (y - bounds.top) / bounds.height - 1);

         // Keep the same direction while crossing the middle of the navbar.
         if (near && !approach.current) approach.current = Math.sign(horizontal) || 1;
         if (!near) approach.current = 0;
         const yaw = horizontal * profile * (1 - near) + approach.current * Math.PI * near;
         if (progress && (getView(yaw).blend === 1 || near === 1)) seek(0);
         // The back is reachable only near the navbar. Keep continuous pitch for the 3D renderer.
         const backTilt = nav?.height ? clamp(2 * (y - nav.top) / nav.height - 1) : vertical;
         onRotate({ yaw, pitch: (vertical + (backTilt - vertical) * near) * maxPitch });
      }
      window.addEventListener("pointermove", followMouse, true);
      return () => window.removeEventListener("pointermove", followMouse, true);
   }, [followNavbar, onRotate, progress, seek]);

   return <><div ref={container} className="bg-portrait" data-drawing={drawing} data-ready={ready} data-pose={orientation}
      title={all && lens.enabled ? undefined : all && !showBack ? "Mové el mouse para girar · Mantené el clic para ver las variantes" :
         all ? "Mové el mouse hacia la barra superior para ver la espalda · Mantené el clic para ver las variantes" :
         illustration ? illustrations[variant] : "Mové el mouse hacia la barra superior para ver la espalda · Doble clic para centrar"}
      onPointerDown={event => {
         if (event.button !== 0 || !event.isPrimary) return;
         event.currentTarget.setPointerCapture(event.pointerId);
         if (all) setPressed(true);
         drag.current = {
            x: event.clientX, y: event.clientY, id: event.pointerId,
            yaw: settings.yaw, pitch: settings.pitch, progress,
         };
      }}
      onPointerMove={event => {
         const start = drag.current;
         if (!event.isPrimary) return;
         if (event.pointerType === "mouse") return;
         if (!start || start.id !== event.pointerId) return;
         const delta = (event.clientX - start.x) / event.currentTarget.clientWidth;
         const tilt = (event.clientY - start.y) / event.currentTarget.clientHeight;
         // Hand a manual scroll override back to the angle by the first eighth-turn.
         if (start.progress) seek(start.progress * Math.max(0, 1 - Math.abs(delta) * 8));
         onRotate({
            yaw: clamp(start.yaw / profile + delta * 2) * profile,
            pitch: Math.max(-maxPitch, Math.min(maxPitch, start.pitch + tilt)),
         });
      }}
      onLostPointerCapture={() => { drag.current = null; setPressed(false); }}
      onDoubleClick={() => onRotate({ yaw: 0, pitch: 0 })}>
      <div className="bg-art">
         {(isolated3D ? views.slice(0, 4) : allViews).map((src, index) => <img key={src} src={src} draggable={false}
            ref={node => { images.current[index] = node; }}
            alt={!isolated3D && src === active ? "Facundo Alvarez con los brazos cruzados" : ""}
            style={{ opacity: !tinted && !drawing && !isolated3D && src === active ? (render ? 1 - effect : 1) : 0 }} />)}
         {tinted && !drawing && <>
            <canvas ref={outgoingTint} aria-hidden="true" style={{ opacity: 0 }} />
            <TintedPose src={active} tint={accentTint} onBeforePaint={savePreviousPose} />
         </>}
         {drawing && <PortraitDrawing tint={accentTint} blink={blink} glitchPreview={glitchPreview} onStart={startDrawing}
            modelSettings={fusion ? settings : undefined} seconds={introSeconds} onFinish={finishDrawing} />}
         {all && !drawing && <span ref={dots} aria-hidden="true" className="bg-pose-dots"
            style={{ color: dotColor, maskImage: `url("${active}")` }} />}
         {all && ready && glitchSeconds > 0 && <PortraitGlitch tint={accentTint} preview={drawing ? glitchPreview : undefined} src={active} seconds={glitchSeconds} />}
      </div>
      {all && lens.enabled && !drawing && <PortraitLens lastMouse={lastMouse} options={lens} src={active}
         settings={settings} yaw={orientations.indexOf(orientation) * profile} pitch={Math.round(tilt) * maxPitch} />}
      {!illustration && <canvas ref={canvas} aria-hidden={!isolated3D} aria-label="Retrato 3D de Facundo Alvarez" style={{ opacity: Math.min(1, effect * 1.6) }} />}
      {failed && <p role="alert">No se pudo iniciar el efecto 3D. Revisá WebGL.</p>}
   </div>
   {showcase && <PortraitLabels orientation={orientation} pitch={Math.round(tilt)} />}
   </>;
}

function Presentation() {
   const video = useRef<HTMLVideoElement>(null);
   const [started, setStarted] = useState(false);
   return <div className="bg-presentation">
      <video ref={video} src={presentation} poster={poster} preload="none" playsInline controls={started}
         aria-label="Facundo Alvarez, diseño y desarrollo. Iagro y Brújula Urbana. Video sin audio de 20 segundos."
         onEnded={() => { setStarted(false); video.current?.load(); }} />
      {!started && <button type="button" aria-label="Reproducir presentación" onClick={() => {
         setStarted(true);
         video.current?.play().catch(() => setStarted(false));
      }}>
         <Play fill="currentColor" />
      </button>}
   </div>;
}


type Orientation = typeof orientations[number];

// Head anchors follow the tilt frames. The torso only moves on turns.
const anchors = {
   front: { head: [[42, 54, 14], [42, 53, 15], [43, 55, 21]], chest: [50, 51], pen: [82, 57] },
   right: { head: [[48, 60, 15], [48, 60, 17], [51, 63, 20]], chest: [60, 51], pen: [72, 59] },
   left: { head: [[40, 52, 15], [40, 52, 17], [37, 49, 20]], chest: [37, 51], pen: [50, 58] },
   back: { head: [[43, 56, 16], [43, 56, 18], [43, 56, 21]], chest: [49, 51], pen: [79, 59] },
} as const;

function labelsForPose(orientation: Orientation, pitch: number) {
   const { head, chest, pen } = anchors[orientation];
   const [left, right, y] = head[pitch + 1];
   return [
      { text: "Software de Calidad", x: left, y, end: 17, cardOffset: 4 },
      { text: "Comprensión del Negocio", x: right, y, end: 83, cardOffset: 4 },
      { text: "Capacitador de Equipos", x: chest[0], y: chest[1], end: 22 },
      { text: "Diseño Avanzado", x: pen[0], y: pen[1], end: 80, bend: orientation === "left" ? 74 : 93 },
   ].map(label => ({ ...label, cardY: label.y - (label.cardOffset ?? 6.5) }));
}

function LabelFrame() {
   const gradient = useId();
   const paint = `url(#${gradient})`;
   return <svg aria-hidden="true" className="bg-label-frame" viewBox="0 0 176 44" preserveAspectRatio="none" fill="none">
      <defs>
         <linearGradient id={gradient} gradientUnits="userSpaceOnUse" x1="0" y1="8" x2="0" y2="36">
            <stop stopColor="var(--label-color, var(--mint))" />
            <stop offset="1" stopColor="color-mix(in srgb, var(--label-color, var(--mint)), black 14%)" />
         </linearGradient>
      </defs>
      <rect x="9" y="8" width="158" height="28" fill={paint} />
      <g stroke={paint} strokeLinecap="round" strokeWidth="3">
         <path pathLength="1" d="M4 8H174" />
         <path pathLength="1" d="M167 2V40" />
         <path pathLength="1" d="M173 36H2" />
         <path pathLength="1" d="M9 42V1" />
      </g>
   </svg>;
}

function connectorPath({ x, y, end, cardY, bend = end }: ReturnType<typeof labelsForPose>[number]) {
   const point = `${x * 3} ${y * 4}`;
   const card = `${end * 3} ${cardY * 4}`;
   const curve = `Q${bend * 3} ${y * 4}`;
   return `M${point} ${curve} ${card}`;
}

function LabelConnector({ path }: { path: string }) {
   const mask = useId();
   return <svg aria-hidden="true" className="bg-label-connector" viewBox="0 0 300 400">
      <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="300" height="400">
         <path d={path} pathLength="1" />
      </mask>
      <path d={path} mask={`url(#${mask})`} />
   </svg>;
}

function BinaryStream({ className }: { className: string }) {
   return <span className={className} aria-hidden="true">
      {Array.from("010101010101", (bit, index) =>
         <i key={index} style={{
            color: `var(--digit-color, ${diamondColors[index % diamondColors.length]})`,
            animationDelay: `calc(var(--flight-cycle) * ${index} / 12)`,
         }}>{bit}</i>
      )}
   </span>;
}

function PortraitLabels({ orientation, pitch }: { orientation: Orientation; pitch: number }) {
   const portraitLabels = useMemo(() => labelsForPose(orientation, pitch), [orientation, pitch]);
   const pointer = useRef<MouseEvent | null>(null);
   const labels = useRef<HTMLUListElement>(null);
   const target = useRef<HTMLButtonElement | null>(null);
   const activation = useRef<number | undefined>(undefined);
   const expiry = useRef(new Map<HTMLButtonElement, number>());
   const reveal = useCallback((point: HTMLButtonElement) => {
      const timers = expiry.current;
      if (timers.has(point)) return;
      point.setAttribute("data-active", "");
      timers.set(point, window.setTimeout(() => {
         point.removeAttribute("data-active");
         timers.delete(point);
      }, 8000));
   }, []);
   useLayoutEffect(() => {
      const list = labels.current!;
      const timers = expiry.current;
      function contact(event: Event) {
         if (event.target instanceof HTMLButtonElement) reveal(event.target);
      }
      list.addEventListener("portraitcontact", contact);
      return () => {
         list.removeEventListener("portraitcontact", contact);
         timers.forEach(timer => window.clearTimeout(timer));
         timers.clear();
      };
   }, [reveal]);
   const selectTarget = useCallback((point: HTMLButtonElement | null) => {
      if (target.current === point) return;
      window.clearTimeout(activation.current);
      target.current?.removeAttribute("data-target");
      target.current = point;
      if (!point || point.hasAttribute("data-active")) return;
      point.setAttribute("data-target", "");
      point.dispatchEvent(new Event("streamstart", { bubbles: true }));
      activation.current = window.setTimeout(() => {
         point.removeAttribute("data-target");
         reveal(point);
      }, 750);
   }, [reveal]);
   useLayoutEffect(() => () => selectTarget(null), [selectTarget]);
   useLayoutEffect(() => {
      const list = labels.current!;
      const points = list.querySelectorAll("button");
      const stage = list.closest(".bg-stage")!;
      const cards = stage.querySelectorAll(".bg-featured");
      const badge = stage.querySelector(".bg-name small");
      const intro = stage.querySelector(".bg-intro");
      const dock = document.querySelector(".portfolio-dock");
      function clear() {
         pointer.current = null;
         selectTarget(null);
      }
      function approach(event: Event) {
         if (!(event instanceof MouseEvent)) return;
         pointer.current = event;
         updateRange();
      }
      function updateRange() {
         const event = pointer.current;
         if (!event) return;
         const rect = list.getBoundingClientRect();
         const bounds = stage.getBoundingClientRect();
         const first = cards[0]?.getBoundingClientRect();
         const second = cards[1]?.getBoundingClientRect();
         // On narrow layouts the project cards sit below the portrait.
         const sideBySide = first && second && first.left !== second.left;
         const left = sideBySide ? Math.min(first.right, second.right) : bounds.left;
         const right = sideBySide ? Math.max(first.left, second.left) : bounds.right;
         const top = badge?.getBoundingClientRect().top ?? rect.top;
         const dockBox = dock?.getBoundingClientRect();
         const bottom = Math.min(dockBox?.height ? dockBox.top : window.innerHeight,
            sideBySide ? bounds.bottom : intro?.getBoundingClientRect().top ?? rect.bottom);
         if (!rect.width || event.clientX < left || event.clientX > right ||
            event.clientY < top || event.clientY > bottom) return selectTarget(null);
         let closest = -1;
         let distance = Infinity;
         let offsetX = 0, offsetY = 0;
         portraitLabels.forEach(({ x, y }, index) => {
            const dx = event.clientX - rect.left - rect.width * x / 100;
            const dy = event.clientY - rect.top - rect.height * y / 100;
            const range = Math.hypot(dx, dy);
            if (range > distance) return;
            closest = index;
            distance = range;
            offsetX = dx;
            offsetY = dy;
         });
         if (closest === -1) return selectTarget(null);
         const point = points[closest];
         selectTarget(point);
         setFlightPath(point, offsetX, offsetY);
         // Flight speed follows proximity independently of the activation delay.
         const reach = Math.hypot(right - left, bottom - top) / 2;
         const rate = 1 + 2 * Math.max(0, 1 - distance / reach);
         point.querySelector(".bg-point-stream")!.getAnimations({ subtree: true })
            .forEach(animation => {
               if (animation instanceof CSSAnimation && animation.animationName !== "point-grow") {
                  animation.updatePlaybackRate(rate);
               }
            });
      }
      updateRange();
      stage.addEventListener("portraitcursor", approach);
      stage.addEventListener("cursorhidden", clear);
      return () => {
         stage.removeEventListener("portraitcursor", approach);
         stage.removeEventListener("cursorhidden", clear);
      };
   }, [portraitLabels, selectTarget]);

   return <ul ref={labels} className="bg-portrait-labels">
      {portraitLabels.map(({ text, x, y, end, cardY }, index) =>
         <li key={text}>
            <button type="button" aria-label={text} style={{ left: `${x}%`, top: `${y}%` }}
               onPointerEnter={event => reveal(event.currentTarget)}
               onFocus={event => reveal(event.currentTarget)}
               onClick={event => {
                  reveal(event.currentTarget);
                  event.currentTarget.focus({ preventScroll: true });
               }}>
               <BinaryStream className="bg-point-stream" />
            </button>
            <LabelConnector path={connectorPath(portraitLabels[index])} />
            <span aria-hidden="true" className="bg-portrait-card" style={{ left: `${end}%`, top: `${cardY}%` }}>
               <LabelFrame />
               <span className="bg-label-copy">{text}</span>
            </span>
         </li>
      )}
   </ul>;
}

function prepareBlockWave(element: HTMLElement) {
   const size = 22;
   const rows = Math.ceil(element.offsetHeight / size);
   const steps = Math.ceil(element.offsetWidth / size) + rows - 1;
   // Move a staircase one square per step, revealing each diagonal together.
   function edge(step: number) {
      const points = Array.from({ length: rows }, (_, row) => {
         const x = (step - row) * size;
         return `${x}px ${row * size}px, ${x}px ${(row + 1) * size}px`;
      });
      return `polygon(0 0, ${points.join(", ")}, 0 ${rows * size}px)`;
   }
   element.style.setProperty("--wave-start", edge(0));
   element.style.setProperty("--wave-end", edge(steps));
   element.style.setProperty("--wave-steps", String(steps));
}

function BusinessIntro({ cardMode, scenery }: Pick<Preferences, "cardMode" | "scenery">) {
   const { search } = useLocation();
   const dialog = useRef<HTMLDialogElement>(null);
   const actions = useRef<HTMLDivElement>(null);
   useLayoutEffect(() => {
      const stage = actions.current!.closest(".bg-stage");
      if (!stage || stage.matches("[data-intro=none]") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const observer = new ResizeObserver(entries => {
         for (const entry of entries) prepareBlockWave(entry.target as HTMLElement);
      });
      stage.querySelectorAll<HTMLElement>(".bg-featured, .bg-actions > *").forEach(element => {
         prepareBlockWave(element);
         observer.observe(element);
      });
      return () => observer.disconnect();
   }, []);
   const [showVideo, setShowVideo] = useState(false);
   return <>
      <div className="bg-name">
         <h2><b>Soluciones Integrales</b><img src={hand} alt="" /></h2>
         <small>
            <b className="bg-business-label">
               <LabelFrame />
               <span className="bg-label-copy">Para empresas</span>
            </b>
            <BinaryStream className="bg-launch-stream" />
            <img src={hand} alt="" />
         </small>
      </div>
      <div className="bg-intro">
         <small>Software Developer & Designer</small>
         <h1><b>Facundo</b><br /><b>Alvarez<span>.</span></b><img src={hand} alt="" /></h1>
      </div>
      <div className="bg-actions" ref={actions}>
         <button onClick={() => { setShowVideo(true); dialog.current?.showModal(); }}>
            <ActionArt kind="potential" />
            <span>Conocé mis potenciales</span><ArrowDownRight aria-hidden="true" />
         </button>
         <Link to={{ search, hash: "#proyectos" }}>
            <ActionArt kind="projects" />
            <span>Proyectos trabajados</span><ArrowDownRight aria-hidden="true" />
         </Link>
      </div>
      <FeaturedProjects cardMode={cardMode} scenery={scenery} />
      <dialog ref={dialog} className="bg-potentials" aria-labelledby="potential-title" onClose={() => setShowVideo(false)}>
         <button aria-label="Cerrar" onClick={() => dialog.current?.close()}><X /></button>
         <h3 id="potential-title">Mis potenciales</h3>
         {showVideo && <Presentation />}
      <ul>
         <li>Análisis del negocio
            <svg viewBox="0 0 100 44" aria-hidden="true">
               <path opacity=".25" strokeWidth="7" strokeLinecap="butt" d="M12 40V31M31 40V23M50 40V28M69 40V19M88 40V10" />
               <path className="bg-trend" pathLength="1" d="M6 26L30 14L50 20L87 4M76 3L88 4L85 15" />
            </svg>
         </li>
         <li>Software de calidad
            <svg viewBox="0 0 100 44" aria-hidden="true">
               <path className="bg-bracket" d="M30 9L16 22L30 35" />
               <path className="bg-bracket" d="M70 9L84 22L70 35" />
               <path className="bg-trend" pathLength="1" d="M39 22L47 30L62 13" />
            </svg>
         </li>
         <li>Aprendizaje en equipo
            <svg viewBox="0 0 100 44" aria-hidden="true">
               <path opacity=".5" strokeDasharray="3 4" d="M21 29L50 10L79 29Z" />
               {[21, 50, 79].map(x => <circle key={x} cx={x} cy={x === 50 ? 10 : 29} r="7" />)}
            </svg>
         </li>
      </ul>
      </dialog>
   </>;
}

const sceneryControls = [
   ["lean", "Inclinación del cerezo", -10, 40, 1, "°"],
   ["size", "Tamaño de números", 7, 20, 1, " px"],
   ["density", "Densidad de números", 10, 100, 1, "%"],
   ["speed", "Velocidad", 0, 3, .1, "×"],
   ["saturation", "Saturación", 0, 200, 1, "%"],
   ["opacity", "Opacidad", 0, 100, 1, "%"],
] as const;

function Experiment({ state, change }: ReturnType<typeof useLabPreferences>) {
   const { search } = useLocation();
   const scroll = useRef<HTMLDivElement>(null);
   const { settings, open, subject, showCopy } = state;
   const isolated = state.mode === "isolated";
   const variant = isolated ? subject : "mixed";
   const showcase = variant === "all" && showCopy;
   const hasScene = !isolated || showcase;
   const [sceneOpen, setSceneOpen] = useState(false);
   const { scenery } = state;
   const [editing, setEditing] = useState(false);
   const [replay, setReplay] = useState(0);
   const introSeconds = state.introSeconds;
   const drawIntro = variant === "all" && state.intro !== "none";
   const progress = isolated ? 0 : state.progress;
   const showEffects = !isolated || subject === "model";
   const initialProgress = useRef(progress);
   const update = (patch: Partial<Settings>) => change({ settings: { ...settings, ...patch } });
   const seek = (fraction: number) => {
      const node = scroll.current!;
      node.scrollTop = fraction * (node.scrollHeight - node.clientHeight);
   };

   useLayoutEffect(() => seek(initialProgress.current), []);
   return <>
      <div className="bg-scroll" data-isolated={isolated} ref={scroll} tabIndex={isolated ? -1 : 0} aria-label="Retrato"
         onScroll={isolated ? undefined : ({ currentTarget: node }) => change({ progress: Math.min(1, Math.max(0,
            node.scrollTop / (node.scrollHeight - node.clientHeight))) })}>
         <div className="bg-stage" data-showcase={showcase} data-cursor={showcase && state.lens.enabled} data-intro={state.intro}>
            {hasScene && <SakuraScene showcase={showcase} settings={scenery} />}
            <Portrait showcase={showcase} key={drawIntro ? `${state.intro}-${replay}` : variant} variant={variant} lens={state.lens} accentTint={state.accentTint} dotColor={state.dotColor} showBack={state.showBack}
               fusion={state.intro === "fusion"} introSeconds={drawIntro ? introSeconds / (showcase ? 2 : 1) : 0}
               glitchSeconds={state.glitch ? state.glitchSeconds : 0}
               settings={settings} progress={progress} onRotate={update} seek={seek} />
            {showcase ? <BusinessIntro cardMode={state.cardMode} scenery={scenery} key={`${state.intro}-copy-${replay}`} /> : (!isolated || showCopy) && <>
               <div className="bg-name">
                  <small>Software Developer & Designer</small>
                  <h1>Facundo<br />Alvarez<span>.</span></h1>
                  {!isolated && <button onClick={() => seek(progress > .95 ? 0 : 1)}>
                     <ArrowDown size={18} style={{ rotate: progress > .95 ? "180deg" : "0deg" }} />
                     {progress > .95 ? "Volver al retrato" : "Ver en código"}
                  </button>}
               </div>
               <div className="bg-intro">
                  <h2>Del diseño<br />al código.</h2>
                  <p>Diseño interfaces y desarrollo aplicaciones web con experiencias 3D.</p>
                  <Link draggable={false} to={{ search, hash: "#proyectos" }}><span>01 / Portfolio</span><strong>Proyectos</strong><ArrowUpRight /></Link>
               </div>
            </>}
         </div>
      </div>
      <div className="bg-tools" data-solo={isolated && !showCopy}>
         {hasScene && sceneOpen && <section aria-label="Fondo 3D">
            {showcase && <label>Tarjetas de trabajos
               <select value={state.cardMode} onChange={event => change({ cardMode: event.target.value === "render" ? "render" : "video" })}>
                  <option value="video">Video</option>
                  <option value="render">Render 3D en vivo</option>
               </select>
            </label>}
            {showcase && <label><input type="checkbox" checked={scenery.cardBinary}
               onChange={e => change({ scenery: { ...scenery, cardBinary: e.target.checked } })} /> Mostrar 0 y 1 en las tarjetas</label>}
            {sceneryControls.map(([key, label, min, max, step, unit]) =>
               <label key={key}>{label} <output>{scenery[key]}{unit}</output>
                  <input aria-label={label} type="range" min={min} max={max} step={step} value={scenery[key]}
                     onChange={e => change({ scenery: { ...scenery, [key]: +e.target.value } })} />
               </label>)}
            <label><input type="checkbox" checked={scenery.animateBits}
               onChange={e => change({ scenery: { ...scenery, animateBits: e.target.checked } })} /> Alternar 0 y 1</label>
            <button onClick={() => change({ scenery: sceneryDefaults })}>Restablecer fondo</button>
         </section>}
         {showEffects && open && !sceneOpen && <section aria-label="Efectos">
            {!isolated && <label>Transición <output>{Math.round(progress * 100)}%</output>
               <input type="range" value={Math.round(progress * 100)} onChange={e => seek(+e.target.value / 100)} />
            </label>}
            <div>
               <button aria-pressed={settings.binary} onClick={() => update({ binary: true })}>0 y 1</button>
               <button aria-pressed={!settings.binary} onClick={() => update({ binary: false })}>Puntos</button>
            </div>
            {settings.binary && <label>
               <input type="checkbox" checked={settings.animateBits}
                  onChange={e => update({ animateBits: e.target.checked })} /> Alternar 0 y 1
            </label>}
            <div>
               <button aria-pressed={settings.original} onClick={() => update({ original: true })}>Original</button>
               <button aria-pressed={!settings.original} onClick={() => update({ original: false })}>Tinta</button>
               <input aria-label="Color de tinta" type="color" value={settings.tint}
                  onChange={e => update({ tint: e.target.value, original: false })} />
            </div>
            <label>Cantidad <output>{settings.density}%</output>
               <input aria-label="Cantidad de patrones" type="range" min="1" max="100" value={settings.density}
                  onChange={e => update({ density: +e.target.value })} />
            </label>
            <label>Tamaño <output>{settings.size.toFixed(1)}×</output>
               <input type="range" min=".6" max="1.6" step=".1" value={settings.size}
                  onChange={e => update({ size: +e.target.value })} />
            </label>
            <button onClick={() => { change({ settings: defaults }); seek(0); }}>Restablecer</button>
         </section>}
         {showEffects && <button aria-expanded={open && !sceneOpen} onClick={() => {
            setSceneOpen(false);
            change({ open: sceneOpen || !open });
         }}>
            {open && !sceneOpen ? <X size={16} /> : <SlidersHorizontal size={16} />} Efectos
         </button>}
         {hasScene && <button aria-expanded={sceneOpen} onClick={() => {
            setEditing(false);
            setSceneOpen(!sceneOpen);
         }}>{sceneOpen ? <X size={16} /> : <SlidersHorizontal size={16} />} Fondo 3D</button>}
         {isolated && (!showcase || editing) && <section aria-label="Contenido aislado">
            <label>Mostrar
               <select value={subject} onChange={event => change({ subject: event.target.value as Preferences["subject"] })}>
                  <optgroup label="Ilustración">
                     {Object.entries(illustrations).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </optgroup>
                  <optgroup label="Modelo 3D">
                     {Object.entries(models).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </optgroup>
               </select>
            </label>
            {subject === "all" && <label className="bg-dot-color">Puntos
               <input type="color" value={state.dotColor} onChange={event => change({ dotColor: event.target.value })} />
            </label>}
            {subject === "all" && <>
               <LensControls options={state.lens} change={lens => change({ lens })} />
               <label className="bg-dot-color">Remera y lapicera
                  <input type="color" value={state.accentTint} onChange={event => change({ accentTint: event.target.value })} />
                  <button type="button" onClick={() => change({ accentTint: originalGreen })}>Original</button>
               </label>
               <label>Inicio
                  <select value={state.intro} onChange={event => change({ intro: event.target.value as Preferences["intro"] })}>
                     <option value="none">Sin animación</option>
                     <option value="draw">Dibujo por capas</option>
                     <option value="fusion">3D (0 y 1) → Dibujo</option>
                  </select>
               </label>
               {drawIntro && <div className="bg-drawing-controls">
                  <label>Duración del dibujo <output>{showcase ? introSeconds / 2 : introSeconds} s</output>
                     <input type="range" min=".5" max="5" step=".1" value={introSeconds}
                        onChange={event => change({ introSeconds: +event.target.value })} />
                  </label>
                  <button onClick={() => setReplay(value => value + 1)}>Repetir</button>
               </div>}
               <label><input type="checkbox" checked={state.showBack}
                  onChange={event => change({ showBack: event.target.checked })} /> Mostrar espalda</label>
               <label><input type="checkbox" checked={state.glitch}
                  onChange={event => change({ glitch: event.target.checked })} /> Glitch con líneas</label>
               {state.glitch && <label className="bg-glitch-interval">Intervalo <output>{state.glitchSeconds} s</output>
                  <input type="range" min="2" max="15" value={state.glitchSeconds}
                     onChange={event => change({ glitchSeconds: +event.target.value })} />
               </label>}
            </>}
            <label><input type="checkbox" checked={showCopy} onChange={() => change({ showCopy: !showCopy })} /> Textos y tarjeta</label>
         </section>}
         {showcase && <button className="bg-configure" aria-label="Configurar portada" aria-expanded={editing}
            onClick={() => { setSceneOpen(false); setEditing(!editing); }}>{editing ? <X size={16} /> : <SlidersHorizontal size={16} />}</button>}
      </div>
   </>;
}

export default function BackgroundLab() {
   const { hash } = useLocation();
   const lab = useLabPreferences(hash);
   const { mode } = lab.state;
   return <div className="bg-lab">
      {mode !== "preview" && <Experiment key={mode} {...lab} />}
      <nav aria-label="Vista de administrador">
         <button aria-pressed={mode === "preview"} onClick={() => lab.change({ mode: "preview" })}>Preview</button>
         <button aria-pressed={mode === "testing"} onClick={() => lab.change({ mode: "testing" })}>Testing BG</button>
         <button aria-pressed={mode === "isolated"} onClick={() => lab.change({ mode: "isolated" })}>Isolated</button>
      </nav>
   </div>;
}
