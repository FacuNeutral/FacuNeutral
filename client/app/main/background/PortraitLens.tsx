import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Settings } from "./particles";
import { views } from "./poses";
import type { Preferences } from "./useLabPreferences";

type Lens = Preferences["lens"];

export function LensControls({ options, change }: { options: Lens; change: (value: Lens) => void }) {
   const sliders = [
      ["radiusPx", "Radio 3D", 19, 252, "px"],
      ["reachPercent", "Alcance de atracción", 10, 120, "%"],
      ["feather", "Suavizado", 0, 60, "%"],
      ["density", "Cantidad", 0, 100, "%"],
      ["attraction", "Atracción", 0, 100, "%"],
      ["wave", "Vibración al hacer clic", 0, 100, "%"],
   ] as const;
   return <details className="bg-lens-controls">
      <summary>Mouse · Lupa 3D</summary>
      <label><input type="checkbox" checked={options.enabled}
         onChange={e => change({ ...options, enabled: e.target.checked })} /> Activar lupa</label>
      <label><input type="checkbox" checked={options.floatingParticles}
         onChange={e => change({ ...options, floatingParticles: e.target.checked })} /> Partículas flotantes</label>
      <label>Partículas atraídas
         <select value={options.pattern} onChange={e => change({ ...options, pattern: e.target.value as Lens["pattern"] })}>
            <option value="model">Igual al modelo</option>
            <option value="binary">0 y 1</option>
            <option value="dots">Puntos</option>
         </select>
      </label>
      <label><input type="checkbox" checked={options.palette}
         onChange={e => change({ ...options, palette: e.target.checked })} /> Verdes del sitio</label>
      {!options.palette && <label className="bg-dot-color">Color de partículas
         <input type="color" value={options.color} onChange={e => change({ ...options, color: e.target.value })} />
      </label>}
      {sliders.map(([key, label, min, max, unit]) => <label key={key}>{label} <output>{options[key]}{unit}</output>
         <input type="range" min={min} max={max} value={options[key]}
            onChange={e => change({ ...options, [key]: +e.target.value })} />
      </label>)}
   </details>;
}

type Props = { lastMouse: RefObject<PointerEvent | null>; options: Lens; src: string; settings: Settings; yaw: number; pitch: number };

export function PortraitLens({ lastMouse, options, src, settings, yaw, pitch }: Props) {
   const model = useRef<HTMLCanvasElement>(null);
   const rim = useRef<HTMLCanvasElement>(null);
   const border = useRef<SVGSVGElement>(null);
   const cursor = useRef<HTMLCanvasElement>(null);
   const refresh = useRef<(() => void) | null>(null);
   const silhouette = useRef<number[]>([]);
   const forehead = useRef([.49, .14]);
   const clock = useRef(0);
   const [draw, setDraw] = useState<(value: Settings) => void>();
   const [failed, setFailed] = useState(false);
   const { binary, original, tint, size, density, animateBits } = settings;
   const bits = options.pattern === "model" ? binary : options.pattern === "binary";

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

   // A small alpha map keeps attraction aligned with the current pose.
   useEffect(() => {
      const image = new Image();
      image.onload = () => {
         // Cache a narrow halo around the actual alpha contour for this pose.
         const light = rim.current!;
         light.width = 648;
         light.height = 864;
         const glow = light.getContext("2d")!;
         glow.shadowColor = "#ffffff";
         glow.shadowBlur = 18;
         glow.drawImage(image, 0, 0, light.width, light.height);
         glow.shadowBlur = 5;
         glow.drawImage(image, 0, 0, light.width, light.height);
         glow.shadowBlur = 0;
         glow.globalCompositeOperation = "destination-out";
         glow.drawImage(image, 0, 0, light.width, light.height);
         const sample = document.createElement("canvas");
         sample.width = 48;
         sample.height = 64;
         const ctx = sample.getContext("2d")!;
         ctx.drawImage(image, 0, 0, 48, 64);
         const pixels = ctx.getImageData(0, 0, 48, 64).data;
         const points: number[] = [];
         let headX = 0, headY = 0, weight = 0;
         for (let i = 0; i < 48 * 64; i++) {
            const k = i * 4;
            if (pixels[k + 3] < 128) continue;
            const x = (i % 48 + .5) / 48, y = (Math.floor(i / 48) + .5) / 64;
            const r = pixels[k], g = pixels[k + 1], b = pixels[k + 2];
            const skin = r > 145 && r > g * 1.15 && g > b;
            points.push(x, y);
            // Estimate the brow from the upper face, including profile poses.
            if (skin && y > .065 && y < .2) {
               const w = Math.exp(-((y - .14) ** 2) * 800);
               headX += x * w;
               headY += y * w;
               weight += w;
            }
         }
         forehead.current = weight ? [headX / weight, headY / weight] : [.5, .14];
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
      const outline = border.current!;
      const overlay = cursor.current!;
      const ctx = overlay.getContext("2d")!;
      const reduced = matchMedia("(prefers-reduced-motion: reduce)");
      const { radiusPx: radius, reachPercent, attraction, feather, color, wave } = options;
      const style = getComputedStyle(stage);
      const mint = style.getPropertyValue("--mint").trim();
      const alternate = style.getPropertyValue("--mint-accent").trim();
      const greens = Array.from({ length: 21 }, (_, i) =>
         `color-mix(in srgb, ${mint} ${100 - i * 5}%, ${alternate})`);
      const count = Math.round(options.density * .72);
      let lastTime = performance.now();
      let inside = false;
      let rotation: Animation | undefined;
      const aspect = .78;
      const width = radius * aspect;
      const side = radius * 2;
      const inset = side * (1 - feather / 200) - 6;
      portrait.style.setProperty("--lens-size", `${2 * width}px ${side}px`);
      portrait.style.setProperty("--lens-angle", Math.atan(1 / aspect) + "rad");
      portrait.style.setProperty("--lens-soft", feather / 4 + "%");
      outline.style.setProperty("--border-offset", `${-inset / 2}px ${-inset * aspect / 2}px`);
      outline.style.width = inset * aspect + "px";
      outline.style.height = inset + "px";
      function resize() {
         const ratio = Math.min(1.5, devicePixelRatio);
         overlay.width = Math.round(innerWidth * ratio);
         overlay.height = Math.round(innerHeight * ratio);
         overlay.style.width = innerWidth + "px";
         overlay.style.height = innerHeight + "px";
         ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      }
      resize();
      window.addEventListener("resize", resize);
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
         const reach = Math.hypot(innerWidth, innerHeight) * reachPercent / 100;
         const proximity = Math.max(0, 1 - distance / reach);
         // Fade the stream at the edges of the central area, independently of the 3D mask.
         const halfWidth = innerWidth * .325 * (reachPercent / 85);
         const edge = Math.min(halfWidth - Math.abs(localX - rect.width / 2),
            y - innerHeight * .14, innerHeight * .975 - y);
         const fade = Math.max(0, Math.min(1, edge / 56));
         const pull = !options.floatingParticles || reduced.matches ? 0 : fade * Math.sqrt(proximity * attraction / 100);
         const strength = reduced.matches ? 0 : wave / 100 * Math.max(0, Math.min(1,
            (now - pressedAt) / 55, held ? 1 : 1 - (now - Math.max(releasedAt, pressedAt + 95)) / 210));
         const jitterX = strength * 4 * Math.sin(now * .13);
         const jitterY = strength * 4 * Math.cos(now * .17);
         const intersects = diamondDistance < radius;
         const cx = localX + jitterX, cy = localY + jitterY;
         portrait.style.setProperty("--lens-center", `${cx}px ${cy}px`);
         portrait.style.setProperty("--lens-position", `${cx - width}px ${cy - radius}px`);
         target.style.opacity = draw && intersects ? "1" : "0";
         if (draw && intersects) portrait.dataset.lens = "true";
         else delete portrait.dataset.lens;

         // Trigger at the silhouette, keeping the inset visible through the exit turn.
         const entered = !!draw && distance < Math.max(inside ? 13 : 9, rect.width / 60);
         if (entered !== inside) {
            inside = entered;
            rotation?.cancel();
            if (!reduced.matches) {
               rotation = outline.animate([
                  { transform: "rotate(0deg)", opacity: inside ? 0 : .86 },
                  { opacity: 1, offset: .4 },
                  { transform: `rotate(${inside ? 180 : -180}deg)`, opacity: inside ? .86 : 0 },
               ], { duration: 290, easing: "ease-out" });
            }
            outline.style.opacity = inside ? ".86" : "0";
         }
         if (intersects && wave && !reduced.matches && (strength || held)) requestPaint();
         overlay.hidden = !pull || !count;
         if (overlay.hidden) return;
         ctx.clearRect(0, 0, innerWidth, innerHeight);
         // Integrate speed so changing distance never skips or reverses a particle.
         const speed = .3 * (.18 + .52 * proximity ** 3);
         clock.current += Math.min(64, Math.max(0, now - lastTime)) * speed / (1250 - 7 * attraction);
         lastTime = now;
         const dx = forehead.current[0] * rect.width - localX;
         const dy = forehead.current[1] * rect.height - localY;
         const spread = Math.min(60, radius * .5);
         const cluster = Math.min(14, rect.width * .028);
         ctx.textAlign = "center";
         ctx.textBaseline = "middle";
         ctx.font = "600 12px monospace";
         for (let i = 0; i < count; i++) {
            const cycle = (clock.current + i * .618034) % 1;
            const travel = cycle ** 1.35;
            const angle = i * 2.4 + cycle;
            const r = spread * Math.sqrt((i + .5) / count) * (1 - travel);
            const targetAngle = (i % 4) * Math.PI * 2 / 3;
            const offset = i % 4 ? cluster : 0;
            const px = Math.cos(angle) * r + (dx + offset * Math.cos(targetAngle)) * travel;
            const py = Math.sin(angle) * r + (dy + offset * Math.sin(targetAngle)) * travel;
            const tone = Math.round(10 + 10 * Math.sin(i * 2.4 + cycle * Math.PI * 2));
            ctx.fillStyle = options.palette ? greens[tone] : color;
            ctx.globalAlpha = Math.min(1, pull * 1.7) * Math.sin(Math.PI * cycle) ** .55;
            if (bits) ctx.fillText(String((i + (animateBits ? Math.floor(now / 240 + i * .37) : 0)) % 2), x + px, y + py);
            else { ctx.beginPath(); ctx.arc(x + px, y + py, 1.5, 0, Math.PI * 2); ctx.fill(); }
         }
         requestPaint();
      }
      function requestPaint() {
         if (!frame) frame = requestAnimationFrame(paint);
      }
      function hide() {
         visible = held = inside = false;
         rotation?.cancel();
         outline.style.opacity = "0";
         portrait.style.removeProperty("--lens-center");
         overlay.hidden = true;
         target.style.opacity = "0";
         delete portrait.dataset.lens;
         cancelAnimationFrame(frame);
         frame = 0;
      }
      function move(event: PointerEvent) {
         if (event.pointerType !== "mouse" || !(event.target instanceof Node) || !stage.contains(event.target)) return hide();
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
      if (last && stage.contains(document.elementFromPoint(last.clientX, last.clientY))) {
         x = last.clientX;
         y = last.clientY;
         visible = true;
         requestPaint();
      } else hide();
      window.addEventListener("pointermove", move, true);
      window.addEventListener("pointerdown", down, true);
      window.addEventListener("pointerup", up, true);
      window.addEventListener("pointercancel", hide);
      window.addEventListener("blur", hide);
      document.documentElement.addEventListener("pointerleave", hide);
      return () => {
         refresh.current = null;
         hide();
         window.removeEventListener("resize", resize);
         window.removeEventListener("pointermove", move, true);
         window.removeEventListener("pointerdown", down, true);
         window.removeEventListener("pointerup", up, true);
         window.removeEventListener("pointercancel", hide);
         window.removeEventListener("blur", hide);
         document.documentElement.removeEventListener("pointerleave", hide);
      };
   }, [options, bits, animateBits, draw, lastMouse]);

   return <>
      <canvas ref={model} className="bg-lens-model" aria-hidden="true" />
      <canvas ref={rim} className="bg-lens-light" aria-hidden="true" />
      <svg ref={border} className="bg-lens-border" aria-hidden="true" viewBox="0 0 100 100"
         preserveAspectRatio="none" fill="none" stroke="white" strokeLinejoin="round">
         <path d="M50 0 L100 50 50 100 0 50 Z" strokeWidth="2" strokeLinecap="round"
            strokeDasharray=".1 6" vectorEffect="non-scaling-stroke" />
         <path d="M50 0 L72 50 50 100 28 50 Z M0 50 L50 30 100 50 50 70 Z"
            strokeOpacity=".46" strokeWidth=".9" vectorEffect="non-scaling-stroke" />
      </svg>
      {createPortal(<canvas className="bg-lens-cursor" ref={cursor} hidden aria-hidden="true" />, document.body)}
      {failed && <p role="alert">No se pudo iniciar la lupa 3D.</p>}
   </>;
}

