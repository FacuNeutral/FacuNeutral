import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import hand from "../assets/images/signature-writing-hand.webp";
import { originalGreen } from "./useLabPreferences";
import type { Settings } from "./particles";
import { poseImage, views } from "./poses";

// Pen coordinates on the 315 × 420 front portrait.
type Point = [number, number];
const holdMs = 400;
const color: Point[] = [
   [134, 83], [169, 81], [106, 54], [177, 31], [122, 100], [196, 78], [129, 145], [188, 142],
   [56, 206], [257, 188], [65, 257], [257, 250], [54, 316], [251, 307],
   [86, 376], [224, 370], [90, 413], [224, 414],
];
const green: Point[] = [
   [224, 414], [127, 410], [178, 366], [141, 351], [170, 284],
   [142, 254], [242, 253], [263, 237], [160, 221], [139, 173],
   [185, 178],
];

function surface(width: number, height: number) {
   const canvas = document.createElement("canvas");
   canvas.width = width;
   canvas.height = height;
   return canvas.getContext("2d")!;
}

function paintPose(image: HTMLImageElement, full: CanvasRenderingContext2D, tint: string, passes?: { base: CanvasRenderingContext2D; accents: CanvasRenderingContext2D }) {
   const { width, height } = full.canvas;
   full.drawImage(image, 0, 0, width, height);
   const pixels = full.getImageData(0, 0, width, height);
   const data = pixels.data;
   const first = passes && new ImageData(new Uint8ClampedArray(data), width, height);
   const rgb = parseInt(tint.slice(1), 16);
   const neck = Math.floor(height * .34) * width * 4;
   for (let k = 0; k < data.length; k += 4) {
      const r = data[k], g = data[k + 1], b = data[k + 2];
      if (!data[k + 3] || g <= r || g <= b) continue;
      if (k >= neck && (g <= r + 6 || g <= b + 4)) continue;
      if (first && k >= neck) first.data[k + 3] = 0;
      // Keep the irises intact. Scale the fabric and pen by their original shading.
      if (k < neck || tint === originalGreen) continue;
      const shade = (g - r) / 160;
      data[k] = r + shade * (rgb >> 16);
      data[k + 1] = r + shade * ((rgb >> 8) & 255);
      data[k + 2] = r + shade * (rgb & 255);
   }
   full.putImageData(pixels, 0, 0);
   if (first && passes) {
      passes.base.putImageData(first, 0, 0);
      for (let k = 3; k < data.length; k += 4) data[k] -= first.data[k];
      passes.accents.putImageData(pixels, 0, 0);
   }
}

function layers(image: HTMLImageElement, width: number, height: number, tint: string) {
   const base = surface(width, height);
   const full = surface(width, height);
   const accents = surface(width, height);
   paintPose(image, full, tint, { base, accents });
   return { base: base.canvas, full: full.canvas, accents: accents.canvas };
}

type PoseProps = {
   src: string;
   tint: string;
   className?: string;
   onBeforePaint?: (canvas: HTMLCanvasElement) => void;
};

export function TintedPose({ src, tint, className, onBeforePaint }: PoseProps) {
   const canvas = useRef<HTMLCanvasElement>(null);
   useLayoutEffect(() => {
      const target = canvas.current!;
      const image = new Image();
      function paint() {
         onBeforePaint?.(target);
         target.width = image.naturalWidth;
         target.height = image.naturalHeight;
         paintPose(image, target.getContext("2d", { willReadFrequently: true })!, tint);
      }
      image.src = src;
      if (image.complete && image.naturalWidth) paint();
      else image.onload = paint;
      return () => { image.onload = null; };
   }, [src, tint, onBeforePaint]);
   return <canvas className={className} aria-hidden="true" ref={canvas} />;
}

function trace(ctx: CanvasRenderingContext2D, path: Point[], progress: number) {
   if (progress <= 0) return path[0];
   const position = Math.min(1, Math.max(0, progress)) * (path.length - 1);
   const index = Math.min(path.length - 2, Math.floor(position));
   const [x, y] = path[index];
   const [endX, endY] = path[index + 1];
   const tip: Point = [x + (endX - x) * (position - index), y + (endY - y) * (position - index)];
   ctx.beginPath();
   ctx.moveTo(...path[0]);
   for (let i = 1; i <= index; i++) ctx.lineTo(...path[i]);
   ctx.lineTo(...tip);
   ctx.stroke();
   return tip;
}

async function binaryLayer(width: number, height: number, settings: Settings, signal: AbortSignal) {
   const images = views.slice(0, 4).map(src => {
      const image = new Image();
      image.src = src;
      return image;
   });
   const [{ createPortrait }] = await Promise.all([
      import("./particles"), Promise.all(images.map(image => image.decode())),
   ]);
   signal.throwIfAborted();
   const model = document.createElement("canvas");
   model.width = width;
   model.height = height;
   const layer = surface(width, height);
   // Copy each updated frame before WebGL discards its drawing buffer.
   layer.globalCompositeOperation = "copy";
   layer.filter = "brightness(115%)";
   const draw = await createPortrait(model, images, signal, false, () => layer.drawImage(model, 0, 0));
   draw({ ...settings, binary: true, yaw: 0, pitch: 0 });
   return layer.canvas;
}

type DrawingProps = {
   tint: string;
   modelSettings?: Settings;
   seconds: number;
   blink: boolean;
   glitchPreview: RefObject<HTMLCanvasElement | null>;
   onStart: () => void;
   onFinish: () => void;
};

export function PortraitDrawing({ tint, modelSettings, seconds, blink, glitchPreview, onStart, onFinish }: DrawingProps) {
   const blinking = useRef(blink);
   useLayoutEffect(() => { blinking.current = blink; }, [blink]);
   const canvas = useRef<HTMLCanvasElement>(null);
   const tone = useRef(tint);
   useLayoutEffect(() => { tone.current = tint; }, [tint]);
   const initialSettings = useRef(modelSettings);
   const pen = useRef<HTMLImageElement>(null);
   const duration = useRef(seconds * 1000);
   useEffect(() => {
      const target = canvas.current!;
      const cursor = pen.current!;
      const image = new Image();
      image.src = views[0];
      const closed = new Image();
      closed.src = poseImage("front", 0, true);
      let frame = 0;
      let cancelled = false;
      const controller = new AbortController();
      Promise.all([image.decode(), cursor.decode().catch(() => null), closed.decode().catch(() => null)]).then(async () => {
         if (cancelled) return;
         const width = target.width = Math.min(1050, Math.ceil(target.clientWidth * devicePixelRatio / 3) * 3);
         const height = target.height = width * 4 / 3;
         const ctx = target.getContext("2d")!;
         const brush = surface(width, height);
         let appliedTone = tone.current;
         let openLayers = layers(image, width, height, appliedTone);
         let closedLayers = closed.naturalWidth ? layers(closed, width, height, appliedTone) : openLayers;
         const paths = [color, green];
         brush.scale(width / 315, height / 420);
         brush.lineCap = brush.lineJoin = "round";
         const settings = initialSettings.current;
         const model = settings ? await binaryLayer(width, height, settings, controller.signal)
            .catch(() => {
               controller.abort();
               return null;
            }) : null;
         if (cancelled) return;
         onStart();
         const start = performance.now();
         function updateGlitch() {
            const preview = glitchPreview.current;
            if (!preview) return;
            if (preview.width !== width) preview.width = width;
            if (preview.height !== height) preview.height = height;
            const overlay = preview.getContext("2d")!;
            overlay.globalCompositeOperation = "copy";
            overlay.drawImage(target, 0, 0);
            overlay.globalCompositeOperation = "source-atop";
            overlay.fillStyle = "#cafff945";
            const step = 5 * width / target.clientWidth;
            for (let y = 0; y < height; y += step) overlay.fillRect(0, y, width, step / 5);
         }
         const fadeMs = model ? 180 : 0;
         function paint(now: number) {
            const elapsed = Math.max(0, now - start);
            const t = Math.max(0, elapsed - fadeMs) / duration.current;
            if (tone.current !== appliedTone) {
               appliedTone = tone.current;
               openLayers = layers(image, width, height, appliedTone);
               closedLayers = closed.naturalWidth ? layers(closed, width, height, appliedTone) : openLayers;
            }
            // Reserve the midpoint for a distinct blink, even on short replays.
            const fromMiddle = Math.abs(t - .5) * duration.current;
            const halfBlink = Math.min(70, duration.current * .10);
            const closedEyes = fromMiddle < halfBlink || (blinking.current && fromMiddle > halfBlink + 60);
            const sources = closedEyes ? closedLayers : openLayers;
            if (t >= 1) {
               cursor.style.opacity = "0";
               if (model && !controller.signal.aborted) controller.abort();
               ctx.clearRect(0, 0, width, height);
               ctx.drawImage(sources.full, 0, 0, width, height);
               updateGlitch();
               if (elapsed >= fadeMs + duration.current + holdMs) onFinish();
               else frame = requestAnimationFrame(paint);
               return;
            }
            const phase = t < .60 ? 0 : 1;
            const progress = phase ? (t - .60) / .33 : (t - .07) / .53;
            ctx.clearRect(0, 0, width, height);
            if (phase) ctx.drawImage(sources.base, 0, 0, width, height);
            brush.globalCompositeOperation = "source-over";
            brush.clearRect(0, 0, 315, 420);
            // Start at iris scale and widen the stroke after crossing both eyes.
            const widening = Math.max(0, Math.min(1, (progress - .06) / .16));
            brush.lineWidth = phase ? 88 : 21 + 121 * widening;
            const [x, y] = trace(brush, paths[phase], progress);
            const offset = t < .07 ? 235 * (1 - t / .07) ** 2 : 170 * (Math.max(0, t - .93) / .07) ** 2;
            cursor.style.opacity = String(Math.min(1, t / .05, (1 - t) / .06));
            cursor.style.transform = `translate(${(x + offset) / 150 * 100 - 11}%, ${y / 150 * 100 - 68}%) rotate(${Math.sin(t * 70) * 6}deg) scale(.6)`;
            brush.globalCompositeOperation = "source-in";
            brush.drawImage(phase ? sources.accents : sources.base, 0, 0, 315, 420);
            ctx.drawImage(brush.canvas, 0, 0);
            if (model) {
               // Only painted pixels cover the live model, including during the accent pass.
               ctx.save();
               ctx.globalCompositeOperation = "destination-over";
               ctx.globalAlpha = 1 - (1 - Math.min(1, elapsed / fadeMs)) ** 3;
               ctx.drawImage(model, 0, 0);
               ctx.restore();
               // Suppress stray particles beyond the illustrated silhouette.
               if (phase) {
                  ctx.globalCompositeOperation = "destination-in";
                  ctx.drawImage(sources.full, 0, 0);
                  ctx.globalCompositeOperation = "source-over";
               }
            }
            updateGlitch();
            frame = requestAnimationFrame(paint);
         }
         frame = requestAnimationFrame(paint);
      }).catch(() => { if (!cancelled) { onStart(); onFinish(); } });
      return () => {
         cancelled = true;
         controller.abort();
         cancelAnimationFrame(frame);
      };
   }, [glitchPreview, onStart, onFinish]);

   return <>
      <canvas ref={canvas} aria-hidden="true" />
      <img className="bg-drawing-hand" ref={pen} src={hand} alt="" draggable={false} />
   </>;
}
