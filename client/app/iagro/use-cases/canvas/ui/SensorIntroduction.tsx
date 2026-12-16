import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { Activity, Bird, ChevronLeft, ChevronRight, CircleDot, CloudRain, Droplets, FlaskConical, PersonStanding, Scale, Signal, Thermometer, Timer, Wheat, Wifi, Wind, type LucideIcon } from "lucide-react";
import type { LoadingSnapshot } from "../core/loadingContext";
import { positionPointerGlow } from "@/main/components/ui/pointer-glow";
import SensorIllustration from "./SensorIllustration";
import "./sensor-introduction.css";

const SENSORS = [
   { id: "supplies", name: "Sensor de suministros", description: "Mide el peso del contenido del silo." },
   { id: "weather", name: "Sensor de clima exterior", description: "Mide las condiciones fuera de la granja." },
   { id: "internet", name: "Internet", description: "Conecta los sensores con la aplicación." },
   { id: "air", name: "Calidad del aire", description: "Supervisa el ambiente del gallinero." },
   { id: "camera", name: "Cámara de detección", description: "Identifica personas y animales." },
] as const;

const MEASUREMENTS: Record<string, { label: string; icon: LucideIcon; value: string }[]> = {
   supplies: [{ label: "Peso", icon: Scale, value: "480 kg" }, { label: "Reserva", icon: Wheat, value: "72 %" }, { label: "Consumo", icon: Activity, value: "18 kg/d" }],
   weather: [{ label: "Temperatura", icon: Thermometer, value: "22,4 °C" }, { label: "Humedad", icon: Droplets, value: "64 %" }, { label: "Viento", icon: Wind, value: "12 km/h" }, { label: "Lluvia", icon: CloudRain, value: "0,2 mm" }],
   internet: [{ label: "Señal", icon: Signal, value: "−58 dBm" }, { label: "Latencia", icon: Timer, value: "24 ms" }, { label: "Enlace", icon: Wifi, value: "150 Mb/s" }],
   air: [{ label: "Temperatura", icon: Thermometer, value: "23,1 °C" }, { label: "Humedad", icon: Droplets, value: "62 %" }, { label: "CO₂", icon: Wind, value: "680 ppm" }, { label: "TVOC", icon: FlaskConical, value: "0,12 mg/m³" }, { label: "HCHO", icon: FlaskConical, value: "0,03 mg/m³" }, { label: "O₂", icon: CircleDot, value: "20,9 %" }],
   camera: [{ label: "Personas", icon: PersonStanding, value: "1 persona" }, { label: "Animales", icon: Bird, value: "8 aves" }, { label: "Movimiento", icon: Activity, value: "Detectado" }],
};
const FRAGMENTS = Array.from({ length: 12 }, (_, index) => {
   const column = index % 4, row = Math.floor(index / 4);
   return {
      clipPath: `inset(${row * 100 / 3}% ${100 - (column + 1) * 25}% ${100 - (row + 1) * 100 / 3}% ${column * 25}%)`,
      "--fragment-x": `${(column - 1.5) * 26}px`, "--fragment-y": `${(row - 1) * 30}px`,
      "--fragment-turn": `${(index % 2 ? 1 : -1) * (8 + column * 5)}deg`, "--fragment-delay": `${index % 4 * 18}ms`,
   } as CSSProperties;
});

type ArtworkPhase = "build" | "disperse" | "assemble" | "settled";
type ArtworkSnapshot = { sharp: string; blurred: string };
const artworkSnapshots = new Map<string, Promise<ArtworkSnapshot>>();

/** Capture one static SVG image; every clipped fragment shares its decoded resource. */
function artworkSnapshot(kind: string, source: SVGSVGElement): Promise<ArtworkSnapshot> {
   const key = `${kind}:${getComputedStyle(source).color}`;
   const cached = artworkSnapshots.get(key);
   if (cached) return cached;
   const snapshot = source.cloneNode(true) as SVGSVGElement;
   snapshot.setAttribute("xmlns", "http://www.w3.org/2000/svg");
   snapshot.setAttribute("width", "160"); snapshot.setAttribute("height", "120");
   snapshot.style.color = getComputedStyle(source).color;
   // Standalone SVG images cannot inherit the page's illustration styles.
   const originals = source.querySelectorAll<SVGElement>("*");
   snapshot.querySelectorAll<SVGElement>("*").forEach((node, index) => {
      const style = getComputedStyle(originals[index]);
      for (const property of ["fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-dasharray", "stroke-dashoffset", "opacity", "transform", "transform-origin", "transform-box", "translate", "rotate", "scale"]) {
         node.style.setProperty(property, style.getPropertyValue(property));
      }
   });
   const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(snapshot))}`;
   const image = new Image(); image.src = url;
   const ready = image.decode().then(async () => {
      // Rasterize once so rotating/scaling fragments reuse pixels rather than re-render SVG.
      const canvas = document.createElement("canvas");
      canvas.width = 320; canvas.height = 240;
      const context = canvas.getContext("2d");
      if (!context) return { sharp: url, blurred: url };
      context.shadowColor = "#0005"; context.shadowBlur = 16; context.shadowOffsetY = 16;
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const sharp = canvas.toDataURL("image/png");
      const blurredCanvas = document.createElement("canvas");
      blurredCanvas.width = canvas.width; blurredCanvas.height = canvas.height;
      const blurredContext = blurredCanvas.getContext("2d");
      if (blurredContext) { blurredContext.filter = "blur(6px)"; blurredContext.drawImage(canvas, 0, 0); }
      const blurred = blurredContext ? blurredCanvas.toDataURL("image/png") : sharp;
      await Promise.all([sharp, blurred].map(async src => { const bitmap = new Image(); bitmap.src = src; await bitmap.decode(); }));
      return { sharp, blurred };
   }).catch(error => { artworkSnapshots.delete(key); throw error; });
   artworkSnapshots.set(key, ready);
   return ready;
}

/** Keep clipped copies alive only while they build, disperse or reassemble. */
function SensorArtwork({ kind, name, revealed }: { kind: string; name: string; revealed: boolean }) {
   const original = useRef<HTMLSpanElement>(null);
   const [snapshot, setSnapshot] = useState<ArtworkSnapshot | null>(null);
   useEffect(() => {
      const source = original.current?.querySelector("svg");
      if (!source) return;
      let cancelled = false;
      void artworkSnapshot(kind, source).then(url => { if (!cancelled) setSnapshot(url); }).catch(() => { /* Keep the SVG fallback if image decoding is unavailable. */ });
      return () => { cancelled = true; };
   }, [kind]);
   const [motion, setMotion] = useState<{ revealed: boolean; phase: ArtworkPhase }>({ revealed, phase: "build" });
   if (motion.revealed !== revealed) {
      setMotion({ revealed, phase: kind === "internet" ? motion.phase : revealed ? "disperse" : "assemble" });
   }
   useEffect(() => {
      if (motion.phase === "settled") return;
      const media = window.matchMedia("(prefers-reduced-motion: reduce)");
      const finish = () => setMotion(current => current === motion ? { ...current, phase: "settled" } : current);
      const timeout = window.setTimeout(finish, media.matches ? 0 : motion.phase === "build" ? 1320 : motion.phase === "disperse" ? 410 : 560);
      const reduce = () => { if (media.matches) finish(); };
      media.addEventListener("change", reduce);
      return () => { window.clearTimeout(timeout); media.removeEventListener("change", reduce); };
   }, [motion]);
   const fragmented = motion.phase !== "settled";
   const fragments = useMemo(() => FRAGMENTS.map((style, index) => <span key={index} className="sensor-art-fragment" style={style} aria-hidden="true"><span className="sensor-build-piece" style={{ "--build-delay": `${index * 42}ms` } as CSSProperties}>{snapshot ? <span className="sensor-fragment-images"><img className="sensor-illustration sensor-fragment-sharp" src={snapshot.sharp} alt="" draggable={false} /><img className="sensor-illustration sensor-fragment-blur" src={snapshot.blurred} alt="" draggable={false} /></span> : <SensorIllustration kind={kind} name={name} />}</span></span>), [snapshot, kind, name]);
   return <div className={kind === "internet" ? "sensor-network-router" : "sensor-art-fragments"} data-phase={motion.phase} role="img" aria-label={name} aria-hidden={kind !== "internet" && revealed}>
      <span ref={original} className="sensor-art-single" data-hidden={fragmented || (kind !== "internet" && revealed)} aria-hidden="true"><SensorIllustration kind={kind} name={name} /></span>
      {fragmented && fragments}
   </div>;
}

/** Clipped pieces disperse before the measurement graphics assemble, and reverse on exit. */
const SensorVisual = memo(function SensorVisual({ kind, name, revealed }: { kind: string; name: string; revealed: boolean }) {
   if (kind === "internet") return <div className="sensor-visual sensor-network-visual" data-revealed={revealed}>
      <SensorArtwork kind={kind} name={name} revealed={revealed} />
      <svg className="sensor-network-links" viewBox="0 0 240 140" aria-hidden={!revealed} aria-label="Transferencia de datos entre los sensores y el router" role="img">
         {["M120 70H40V28", "M120 70H200V28", "M120 70H40V112", "M120 70H200V112"].map((path, index) => <g key={path} style={{ "--link-delay": `${index * 230}ms` } as CSSProperties}>
            <path d={path} /><circle r="2.5" className="sensor-network-packet" style={{ offsetPath: `path('${path}')` }} />
         </g>)}
         {SENSORS.filter(sensor => sensor.id !== "internet").map((sensor, index) => <svg key={sensor.id} className="sensor-network-node" x={index % 2 ? 174 : 14} y={index < 2 ? 5 : 89} width="52" height="42" viewBox="0 0 160 120"><title>{sensor.name}</title><SensorIllustration kind={sensor.id} name={sensor.name} /></svg>)}
      </svg>
   </div>;
   return <div className="sensor-visual" data-revealed={revealed}>
      <SensorArtwork kind={kind} name={name} revealed={revealed} />
      <div className="sensor-measurements" aria-hidden={!revealed} aria-label="Valores de ejemplo" title="Valores ilustrativos, sin conexión a sensores reales">
         <ul>{MEASUREMENTS[kind].map(({ label, icon: Icon, value }, index) => <li key={label} aria-label={`${label}: ${value} (ejemplo)`} style={{ "--measurement-index": index, "--measurement-x": `${index % 2 ? 16 : -16}px` } as CSSProperties}>
            <span className="sensor-measurement-swap" aria-hidden="true"><Icon /><span className="sensor-measurement-value">{value}</span></span><span aria-hidden="true">{label}</span>
         </li>)}</ul>
      </div>
   </div>;
});

type AppLinkTarget = "panel" | "device";

function SensorDataLink({ sensor, target, pageZoom }: { sensor: string; target: AppLinkTarget; pageZoom: number }) {
   const layer = useRef<SVGSVGElement>(null);
   const gradient = useId();
   const [route, setRoute] = useState<{ path: string; x: number; y: number } | null>(null);

   useLayoutEffect(() => {
      const svg = layer.current!;
      const section = svg.parentElement!;
      const host = section.closest(".environment-designer");
      const grid = section.querySelector(".sensor-grid");
      const card = grid?.querySelector(`[data-sensor="${sensor}"]`);
      const app = host?.querySelector(target === "device" ? ".device-preview" : ".story-app-panel");
      const dialogue = host?.querySelector(".story-narrator");
      if (!host || !grid || !card || !app || !dialogue) return;

      const update = () => {
         const origin = svg.getBoundingClientRect();
         const localRect = (element: Element) => {
            const rect = element.getBoundingClientRect();
            return new DOMRect((rect.left - origin.left) / pageZoom, (rect.top - origin.top) / pageZoom, rect.width / pageZoom, rect.height / pageZoom);
         };
         const { left, bottom, width, height } = localRect(card);
         const cards = localRect(grid);
         const panel = localRect(app);
         const laneTop = Math.max(cards.bottom + 12, panel.top + 12);
         const laneBottom = Math.min(localRect(dialogue).top - 16, panel.bottom - 12);
         const startX = Math.round(left + width / 2);
         const startY = Math.round(bottom);
         const x = panel.left;
         if (!width || !height || x <= startX + 8 || laneBottom < laneTop) {
            setRoute(null);
            return;
         }
         // Ramp up the clearance from 12px at 2560px to 56px at 1920px.
         const narrowerViewport = Math.min(1, Math.max(0, (2560 - window.innerWidth) / (2560 - 1920)));
         const cardClearance = 12 + 44 * narrowerViewport;
         const y = Math.min(laneBottom, Math.max(laneTop, cards.bottom + cardClearance, panel.top + panel.height / 2));
         // Cards above the bottom row leave through the nearest usable gutter.
         let path = `M ${startX} ${startY}`;
         let turnX = startX;
         if (bottom < cards.bottom - 48) {
            const rightGutter = Math.round(cards.right + 10);
            turnX = rightGutter < x - 8 && left + width / 2 >= cards.left + cards.width / 2 - 1
               ? rightGutter : Math.round(cards.left - 10);
            path += ` V ${startY + 3} H ${turnX}`;
         }
         const radius = Math.min(8, (x - turnX) / 2, (y - startY) / 2);
         path += ` V ${y - radius} Q ${turnX} ${y} ${turnX + radius} ${y} H ${x}`;
         setRoute(previous => previous?.path === path ? previous : { path, x, y });
      };

      const observer = new ResizeObserver(update);
      for (const element of [host, svg, grid, card, app, dialogue]) observer.observe(element);
      // Entry and drawer transitions can move the panel without resizing it.
      const layoutSettled = (event: Event) => {
         if (event.target instanceof Element && (event.target === card || event.target === dialogue || event.target.contains(app))) update();
      };
      host.addEventListener("transitionend", layoutSettled);
      host.addEventListener("animationend", layoutSettled);
      window.addEventListener("resize", update);
      update();
      return () => {
         observer.disconnect();
         host.removeEventListener("transitionend", layoutSettled);
         host.removeEventListener("animationend", layoutSettled);
         window.removeEventListener("resize", update);
      };
   }, [sensor, target, pageZoom]);

   return <svg ref={layer} className="sensor-data-link" data-link-sensor={sensor} aria-hidden="true">
      <defs><linearGradient id={gradient}><stop stopColor="#42e2b4" /><stop offset="1" stopColor="#cefa56" /></linearGradient></defs>
      {route && <>
         <path className="sensor-data-line" d={route.path} stroke={`url(#${gradient})`} />
         <path className="sensor-data-packets" d={route.path} />
         <circle className="sensor-data-receiver" cx={route.x} cy={route.y} r="3" />
      </>}
   </svg>;
}

/** Lightweight sensor illustrations keep the introduction independent of the 3D renderer. */
export default function SensorIntroduction({ linkTarget, pageZoom }: { linkTarget: AppLinkTarget | null; pageZoom: number }) {
   const grid = useRef<HTMLDivElement>(null);
   const pointerBounds = useRef<{ card: HTMLElement; rect: DOMRect } | null>(null);
   const pointerFrame = useRef(0);
   useEffect(() => {
      const invalidate = () => { pointerBounds.current = null; };
      window.addEventListener("resize", invalidate);
      window.addEventListener("scroll", invalidate, true);
      return () => { cancelAnimationFrame(pointerFrame.current); window.removeEventListener("resize", invalidate); window.removeEventListener("scroll", invalidate, true); };
   }, []);
   const [hovered, setHovered] = useState<string | null>(null);
   const [focused, setFocused] = useState<string | null>(null);
   const revealed = hovered ?? focused;
   useEffect(() => {
      window.dispatchEvent(new CustomEvent("farm-sensor-hover", { detail: revealed }));
   }, [revealed]);
   const [carousel, setCarousel] = useState(() => window.matchMedia("(max-width: 1071px)").matches);
   const [position, setPosition] = useState(0);
   const activeIndex = ((position % SENSORS.length) + SENSORS.length) % SENSORS.length;
   const touchStart = useRef<{ x: number; y: number } | null>(null);
   const navigate = (index: number) => {
      const distance = ((index - activeIndex + SENSORS.length + 2) % SENSORS.length) - 2;
      setPosition(current => current + distance);
      setHovered(null); setFocused(null);
   };
   useEffect(() => {
      const media = window.matchMedia("(max-width: 1071px)");
      const update = () => setCarousel(media.matches);
      media.addEventListener("change", update);
      return () => media.removeEventListener("change", update);
   }, []);
   useEffect(() => {
      const root = grid.current;
      if (!carousel || !root) return;
      let accumulated = 0, lastMove = -Infinity;
      const wheel = (event: WheelEvent) => {
         if (event.ctrlKey) return;
         event.preventDefault();
         if (performance.now() - lastMove < 240) return;
         const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
         accumulated += delta * (event.deltaMode === 1 ? 16 : 1);
         if (Math.abs(accumulated) < 28) return;
         const direction = accumulated > 0 ? 1 : -1;
         setPosition(current => current + direction);
         setHovered(null); setFocused(null);
         accumulated = 0; lastMove = performance.now();
      };
      root.addEventListener("wheel", wheel, { passive: false });
      return () => root.removeEventListener("wheel", wheel);
   }, [carousel]);
   const move = (event: PointerEvent<HTMLElement>) => {
      const card = event.currentTarget, clientX = event.clientX, clientY = event.clientY;
      cancelAnimationFrame(pointerFrame.current);
      pointerFrame.current = requestAnimationFrame(() => {
         const rect = pointerBounds.current?.card === card ? pointerBounds.current.rect : card.getBoundingClientRect();
         pointerBounds.current = { card, rect };
         positionPointerGlow(card, rect, clientX, clientY);
      });
   };
   return <section className="sensor-introduction" aria-label="Sensores de la granja">
      {revealed && linkTarget && <SensorDataLink key={revealed} sensor={revealed} target={linkTarget} pageZoom={pageZoom} />}
      <div ref={grid} className="sensor-grid" data-carousel={carousel} role={carousel ? "region" : undefined} aria-roledescription={carousel ? "carrusel" : undefined} aria-label={carousel ? "Sensores · desplaza para explorar" : undefined}
         onPointerDown={event => { if (carousel && event.pointerType !== "mouse") touchStart.current = { x: event.clientX, y: event.clientY }; }}
         onPointerCancel={() => { touchStart.current = null; }}
         onPointerUp={event => {
            const start = touchStart.current; touchStart.current = null;
            if (!carousel || !start) return;
            const x = start.x - event.clientX, y = start.y - event.clientY;
            const delta = Math.abs(x) > Math.abs(y) ? x : y;
            if (Math.abs(delta) > 30) navigate(activeIndex + (delta > 0 ? 1 : -1));
         }}
         onKeyDown={event => {
            if (!carousel || !["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
            event.preventDefault();
            navigate(event.key === "Home" ? 0 : event.key === "End" ? SENSORS.length - 1 : activeIndex + (["ArrowRight", "ArrowDown"].includes(event.key) ? 1 : -1));
            grid.current?.focus();
         }} tabIndex={carousel ? 0 : undefined}>
         {SENSORS.map((sensor, index) => <figure key={sensor.id} data-sensor={sensor.id} data-current={index === activeIndex} data-near={Math.abs(((index - activeIndex + 7) % 5) - 2) <= 1} style={{ "--orbit-angle": `${(index - position) * 72}deg`, zIndex: carousel ? 5 - Math.abs(((index - activeIndex + 7) % 5) - 2) : undefined } as CSSProperties} className={`sensor-card${sensor.id === "internet" ? " sensor-card-network" : ""}`} tabIndex={carousel && index !== activeIndex ? -1 : 0} inert={carousel && index !== activeIndex} aria-hidden={carousel && index !== activeIndex}
            onPointerEnter={event => { setHovered(sensor.id); pointerBounds.current = null; move(event); }} onPointerMove={move} onPointerLeave={() => setHovered(null)}
            onFocus={event => { if (event.currentTarget.matches(":focus-visible")) setFocused(sensor.id); }} onBlur={() => setFocused(null)}>
            <div className="sensor-card-content"><SensorVisual kind={sensor.id} name={sensor.name} revealed={revealed === sensor.id} /><figcaption><strong>{sensor.name}</strong><p>{sensor.id === "air" ? <>Supervisa el ambiente<br />del gallinero.</> : sensor.id === "camera" ? <>Identifica personas<br />y animales.</> : sensor.id === "supplies" ? <>Mide el peso del contenido<br />del silo.</> : sensor.id === "internet" ? <>Conecta los sensores<br />con la aplicación.</> : sensor.description}</p></figcaption></div>
         </figure>)}
         {carousel && <><button className="sensor-carousel-arrow sensor-carousel-previous" aria-label="Sensor anterior" onClick={() => navigate(activeIndex - 1)}><ChevronLeft /></button><button className="sensor-carousel-arrow sensor-carousel-next" aria-label="Sensor siguiente" onClick={() => navigate(activeIndex + 1)}><ChevronRight /></button><div className="sensor-carousel-pagination" aria-label="Seleccionar sensor">{SENSORS.map((sensor, index) => <button key={sensor.id} aria-label={sensor.name} aria-current={index === activeIndex ? "true" : undefined} onClick={() => navigate(index)} />)}</div></>}
      </div>
   </section>;
}

/** Place actual preparation tasks immediately above the dialogue without covering it. */
export function IntroductionLoadingStatus({ snapshot, active, progress }: { snapshot: LoadingSnapshot; active: boolean; progress: number }) {
   const filterId = `loading-dissolve-${useId().replace(/:/g, "")}`;
   const threshold = useRef<SVGFEFuncAElement>(null);
   const host = useRef<HTMLDivElement>(null);
   const [visible, setVisible] = useState(active);
   useEffect(() => {
      if (active) {
         threshold.current?.setAttribute("intercept", "1");
         host.current?.style.removeProperty("filter");
         const frame = requestAnimationFrame(() => setVisible(true));
         return () => cancelAnimationFrame(frame);
      }
      if (!visible) return;
      const duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 650;
      const started = performance.now();
      let frame = 0;
      const tick = (now: number) => {
         // Let the final width/egg transition reach 100% before dissolving.
         const fraction = duration ? Math.max(0, Math.min(1, (now - started - 350) / duration)) : 1;
         host.current?.style.setProperty("filter", `url(#${filterId})`);
         threshold.current?.setAttribute("intercept", String(1 - fraction * 23));
         if (fraction < 1) frame = requestAnimationFrame(tick);
         else setVisible(false);
      };
      frame = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(frame);
   }, [active, visible, filterId]);
   if (!active && !visible) return null;
   const tasks = snapshot.tasks ?? [{ id: "prepare", label: snapshot.label, state: "active" }];
   const completed = tasks.filter(task => task.state === "complete");
   const previous = completed[completed.length - 1];
   const current = tasks.find(task => task.state === "active");
   return <div ref={host} className="story-loading" data-complete={!active} aria-hidden={!active} style={{ "--story-load-progress": `${progress}%` } as CSSProperties}>
      <svg width="0" height="0" aria-hidden="true" style={{ position: "absolute", pointerEvents: "none" }}><defs>
         <filter id={filterId} x="-10%" y="-20%" width="120%" height="140%" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="1" seed="17" result="noise" />
            <feColorMatrix in="noise" type="matrix" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 1 0 0 0 0" />
            <feComponentTransfer result="dissolve"><feFuncA ref={threshold} type="linear" slope="22" intercept="1" /></feComponentTransfer>
            <feComposite in="SourceGraphic" in2="dissolve" operator="in" />
         </filter>
      </defs></svg>
      <span className="story-loading-percent">{Math.round(progress)}%</span>
      <div className="story-loading-track" role="progressbar" aria-label="Carga del escenario" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
         <div className="story-loading-fill" />
         <span className="story-loading-egg" aria-hidden="true" />
      </div>
      <div className="introduction-loading-status" role="status" aria-label="Tareas de carga">
      {[previous, current].filter(task => task !== undefined).map(task => <div key={task.id} data-state={task.state}><span aria-hidden="true">{task.state === "complete" ? "✓" : <i />}</span>{task.label}</div>)}
      </div>
   </div>;
}
