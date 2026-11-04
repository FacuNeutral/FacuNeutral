import { memo, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type FocusEvent } from "react";
import { Activity, Bird, ChevronLeft, ChevronRight, CircleDot, CloudRain, Droplets, FlaskConical, PersonStanding, Scale, Signal, Thermometer, Timer, Wheat, Wifi, Wind, type LucideIcon } from "lucide-react";
import type { LoadingSnapshot } from "../core/loadingContext";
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

/** Lightweight sensor illustrations keep the introduction independent of the 3D renderer. */
const SensorIllustration = memo(function SensorIllustration({ kind, name }: { kind: string; name: string }) {
   return <svg className={`sensor-illustration sensor-illustration-${kind}`} viewBox="0 0 160 120" role="img" aria-label={name} fill="none">
      <ellipse cx="80" cy="106" rx="43" ry="5" fill="#000" opacity=".4" />
      {kind === "supplies" ? <>
         <path d="m45 35 35-10 35 10-8 45-22 12H70L52 80Z" fill="#8e9992" stroke="#c7d0ca" />
         <path d="m45 35 35 10 35-10M80 45v45" stroke="#4b5750" strokeWidth="2" />
         <path d="m43 31 37-11 37 11-2 7-35 10-35-10Z" fill="#c3cbc4" stroke="#e5ebe5" />
         <path d="M46 100v5c0 11 68 11 68 0v-5" fill="#315a4e" stroke="currentColor" strokeWidth="1.5" />
         <ellipse cx="80" cy="100" rx="34" ry="10" fill="#274a3f" stroke="currentColor" strokeWidth="2.5" />
         <ellipse cx="80" cy="100" rx="25" ry="6" fill="#3de0c526" stroke="#a5eadb" strokeWidth=".7" />
         <path d="M67 87v10m26-10v10" stroke="#b4c4b9" strokeWidth="4" />
         <rect x="68" y="104" width="24" height="7" rx="1.5" fill="#122a22" stroke="currentColor" strokeWidth=".6" />
         <path d="M74 107h12" stroke="currentColor" strokeWidth="1.4" />
         <rect x="92" y="49" width="29" height="27" rx="3" fill="#34483b" stroke="#bdcbbf" />
         <path d="M99 68v-7m7 7V56m7 12v-4" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
         <circle cx="115" cy="53" r="1.5" fill="currentColor" />
      </> : kind === "internet" ? <>
         <path d="M48 68 42 22m69 45 7-45" stroke="#c9d3cc" strokeWidth="5" strokeLinecap="round" />
         <path d="m35 74 48-12 44 13-5 21-49 11-38-14Z" fill="#708177" stroke="#c4d0c6" />
         <path d="m35 74 38 13 54-12M73 87v20" stroke="#d3dcd5" />
         <path d="m80 96 30-7" stroke="#2c4637" strokeWidth="5" />
         {[0, 1, 2].map(index => <circle key={index} cx={49 + index * 7} cy={88 + index * 2} r="1.8" fill="currentColor" />)}
         <path d="M64 39q17-16 34 0m-27 8q10-10 20 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
         <circle cx="81" cy="53" r="2" fill="currentColor" />
      </> : kind === "weather" ? <>
         <path d="M80 37v65m-3-36H42m38 9h35" stroke="#b8c9c1" strokeWidth="4" strokeLinecap="round" />
         <path d="m80 99-22 9m22-9 22 9" stroke="#748d7e" strokeWidth="4" strokeLinecap="round" />
         <g className="sensor-weather-cups">
            <path d="m80 29-27-9m27 9 28-10m-28 10 2 13" stroke="#a4c0b1" strokeWidth="2.5" />
            <path d="M40 16q11-9 22 0v5q-11 9-22 0Zm60-1q11-9 22 0v5q-11 9-22 0ZM73 41q10-7 20 0v4q-10 8-20 0Z" fill="#b7d6c5" stroke="#e5f5ea" />
            <ellipse cx="80" cy="29" rx="4" ry="3" fill="currentColor" />
         </g>
         <path d="M29 57h28l-5 14H34Z" fill="#8bb6a3" stroke="#d6eee0" />
         <ellipse cx="43" cy="57" rx="14" ry="4" fill="#1e4d3a" stroke="currentColor" strokeWidth="1.5" />
         <path d="M38 72h10v14H38Z" fill="#5e8975" stroke="#c2dacb" />
         <path d="M113 67h11v19h-11Z" fill="#375a46" stroke="#a6c6b1" />
         <path d="m111 65 14-4 3 5-15 4Z" fill="#b5cfbd" />
         <path d="m72 52 16-3 4 8-20 4Z" fill="#bed6c6" />
         {[64, 70, 76].map(y => <path key={y} d={`m72 ${y} 17-3v4l-17 3Z`} fill="#8da997" stroke="#d2e2d6" strokeWidth=".5" />)}
         <g className="sensor-weather-rain" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m32 35-2 7m14-5-2 7m14-12-2 7" /></g>
         <path className="sensor-weather-wind" d="M99 37h31c12 0 13-13 3-13m-30 22h29c10 0 11 11 2 11" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" opacity=".8" />
      </> : kind === "air" ? <>
         <path d="m50 31 52-8 13 10v63l-52 9-13-11Z" fill="#68736e" stroke="#a2aea6" />
         <path d="m50 31 13 10 52-8M63 41v64" stroke="#bec9c1" />
         <path d="m72 49 33-5v18l-33 5Z" fill="#1d2924" stroke="#88998e" />
         <path d="m77 58 5-1 3-5 5 8 4-6 6-1" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
         {[77, 83, 89].map(y => <path key={y} d={`m74 ${y} 29-4`} stroke="#26362d" strokeWidth="2" strokeLinecap="round" />)}
         <g className="sensor-air-streams" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" fill="none">
            {["M145 60C128 60 124 75 91 75", "M142 84C124 89 117 80 88 81", "M136 108C117 105 116 86 91 87", "M19 65C36 58 46 78 78 77", "M22 103C43 105 49 88 80 87", "M149 72C130 69 118 81 96 81"].map((path, index) => <path key={path} d={path} pathLength="1" style={{ "--air-duration": `${1900 + index * 317}ms`, "--air-delay": `${-index * 713}ms` } as CSSProperties} />)}
         </g>
      </> : <>
         <path d="M57 76v22H36" stroke="#86938d" strokeWidth="8" strokeLinejoin="round" />
         <rect x="27" y="87" width="9" height="23" rx="2" fill="#abb7af" />
         <path d="m40 38 57-11 29 18-7 36-57 9-25-20Z" fill="#c1c9c3" stroke="#edf1ed" />
         <path d="m62 55 64-10-7 36-57 9Z" fill="#39483f" />
         <path d="m36 36 61-12 33 19-68 13-28-15Z" fill="#e1e5dd" />
         <g className="sensor-camera-lens">
            <ellipse cx="94" cy="66" rx="17" ry="19" transform="rotate(12 94 66)" fill="#101d18" stroke="#8a9f91" strokeWidth="2" />
            <ellipse cx="94" cy="66" rx="10" ry="12" fill="#344d40" />
            <ellipse cx="90" cy="61" rx="4" ry="5" fill="currentColor" opacity=".8" />
         </g>
         <g className="sensor-camera-scan" fill="none" stroke="currentColor" strokeWidth=".8" strokeLinecap="round">
            <path d="m103 61 40-14m-38 19 43 1m-45 5 40 17" />
            <path className="sensor-camera-scan-front" d="M131 51q12 16 0 33" />
         </g>
         <circle cx="110" cy="51" r="2" fill="currentColor" />
      </>}
   </svg>;
});

/** One shared diamond field follows the hovered card instead of restarting for each sensor. */
export default function SensorIntroduction() {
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
   const [carousel, setCarousel] = useState(() => window.matchMedia("(max-width: 1071px)").matches);
   const [position, setPosition] = useState(0);
   const activeIndex = ((position % SENSORS.length) + SENSORS.length) % SENSORS.length;
   const touchStart = useRef<{ x: number; y: number } | null>(null);
   const navigate = (index: number) => {
      const distance = ((index - activeIndex + SENSORS.length + 2) % SENSORS.length) - 2;
      setPosition(current => current + distance);
      setHovered(null); setFocused(null);
      if (grid.current) grid.current.dataset.active = "false";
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
         setHovered(null); setFocused(null); root.dataset.active = "false";
         accumulated = 0; lastMove = performance.now();
      };
      root.addEventListener("wheel", wheel, { passive: false });
      return () => root.removeEventListener("wheel", wheel);
   }, [carousel]);
   const highlight = (card: HTMLElement) => {
      const root = grid.current!;
      const bounds = root.getBoundingClientRect(), rect = card.getBoundingClientRect();
      pointerBounds.current = { card, rect };
      root.style.setProperty("--sensor-center-x", `${rect.left - bounds.left + rect.width / 2}px`);
      root.style.setProperty("--sensor-center-y", `${rect.top - bounds.top + rect.height / 2}px`);
      root.style.setProperty("--sensor-card-size", `${Math.max(rect.width, rect.height)}px`);
      root.dataset.active = "true";
   };
   const move = (event: PointerEvent<HTMLElement>) => {
      const card = event.currentTarget, clientX = event.clientX, clientY = event.clientY;
      cancelAnimationFrame(pointerFrame.current);
      pointerFrame.current = requestAnimationFrame(() => {
         const rect = pointerBounds.current?.card === card ? pointerBounds.current.rect : card.getBoundingClientRect();
         pointerBounds.current = { card, rect };
         const x = clientX - rect.left, y = clientY - rect.top;
         card.style.setProperty("--sensor-mouse-x", `${x}px`);
         card.style.setProperty("--sensor-mouse-y", `${y}px`);
         card.style.setProperty("--sensor-mouse-angle", `${Math.atan2(y - rect.height / 2, x - rect.width / 2) * 180 / Math.PI + 90}deg`);
      });
   };
   const blur = (event: FocusEvent<HTMLElement>) => {
      setFocused(null);
      if (!grid.current?.contains(event.relatedTarget)) grid.current!.dataset.active = "false";
   };
   return <section className="sensor-introduction" aria-label="Sensores de la granja">
      <div ref={grid} className="sensor-grid" data-active="false" data-carousel={carousel} role={carousel ? "region" : undefined} aria-roledescription={carousel ? "carrusel" : undefined} aria-label={carousel ? "Sensores · desplaza para explorar" : undefined}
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
         <div className="sensor-diamonds" aria-hidden="true"><i><span /></i><i><span /></i><i><span /></i></div>
         {SENSORS.map((sensor, index) => <figure key={sensor.id} data-sensor={sensor.id} data-current={index === activeIndex} data-near={Math.abs(((index - activeIndex + 7) % 5) - 2) <= 1} style={{ "--orbit-angle": `${(index - position) * 72}deg`, zIndex: carousel ? 5 - Math.abs(((index - activeIndex + 7) % 5) - 2) : undefined } as CSSProperties} className={`sensor-card${sensor.id === "internet" ? " sensor-card-network" : ""}`} tabIndex={carousel && index !== activeIndex ? -1 : 0} inert={carousel && index !== activeIndex} aria-hidden={carousel && index !== activeIndex}
            onPointerEnter={event => { setHovered(sensor.id); highlight(event.currentTarget); move(event); }} onPointerMove={move} onPointerLeave={() => { setHovered(null); grid.current!.dataset.active = "false"; }}
            onFocus={event => { setFocused(sensor.id); highlight(event.currentTarget); }} onBlur={blur}>
            <div className="sensor-card-content"><SensorVisual kind={sensor.id} name={sensor.name} revealed={(hovered ?? focused) === sensor.id} /><figcaption><strong>{sensor.name}</strong><p>{sensor.id === "air" ? <>Supervisa el ambiente<br />del gallinero.</> : sensor.id === "camera" ? <>Identifica personas<br />y animales.</> : sensor.id === "supplies" ? <>Mide el peso del contenido<br />del silo.</> : sensor.id === "internet" ? <>Conecta los sensores<br />con la aplicación.</> : sensor.description}</p></figcaption></div>
         </figure>)}
         {carousel && <><button className="sensor-carousel-arrow sensor-carousel-previous" aria-label="Sensor anterior" onClick={() => navigate(activeIndex - 1)}><ChevronLeft /></button><button className="sensor-carousel-arrow sensor-carousel-next" aria-label="Sensor siguiente" onClick={() => navigate(activeIndex + 1)}><ChevronRight /></button><div className="sensor-carousel-pagination" aria-label="Seleccionar sensor">{SENSORS.map((sensor, index) => <button key={sensor.id} aria-label={sensor.name} aria-current={index === activeIndex ? "true" : undefined} onClick={() => navigate(index)} />)}</div></>}
      </div>
   </section>;
}

/** Place actual preparation tasks immediately above the dialogue without covering it. */
export function IntroductionLoadingStatus({ snapshot, active }: { snapshot: LoadingSnapshot; active: boolean }) {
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
   const progress = Math.max(0, Math.min(100, active ? snapshot.progress : 100));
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
