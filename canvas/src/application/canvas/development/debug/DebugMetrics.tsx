import { useEffect, useRef } from "react";
import { addAfterEffect, addEffect, useFrame, useThree } from "@react-three/fiber";
import { InstancedMesh, Mesh } from "three";
import { createGpuFrameTimer } from "./gpuFrameTimer";

export interface DebugMetrics {
   fps: number; p95: number; stalls: number; sceneTriangles: number; triangles: number; calls: number; textures: number; geometries: number; dpr: number;
   cpuMs: number | null; gpuMs: number | null; gpuTimingSupported: boolean; heapMiB: number | null; sceneBuffersMiB: number;
   heapLimitMiB: number | null;
}
/** Sample outside React's frame updates and accumulate all composer and shadow passes. */
export default function DebugMetricsBridge({ onSample }: { onSample: (metrics: DebugMetrics) => void }) {
   const gl = useThree(state => state.gl);
   const scene = useThree(state => state.scene);
   const sample = useRef(onSample);
   const timing = useRef({ started: 0, ended: 0, rendered: false });
   sample.current = onSample;
   // Start at this canvas's first frame callback; stop after its last render pass.
   useFrame(() => { timing.current = { started: performance.now(), ended: 0, rendered: false }; }, -Infinity);
   useEffect(() => {
      const previousAutoReset = gl.info.autoReset;
      gl.info.autoReset = false;
      let last = 0, started = 0, stalls = 0;
      const durations: number[] = [];
      const cpuDurations: number[] = [];
      const gpuTimer = createGpuFrameTimer(gl.getContext() as WebGL2RenderingContext);
      const previousRender = gl.render;
      const profiledRender: typeof gl.render = function (...args) {
         if (!timing.current.rendered) gpuTimer.begin();
         timing.current.rendered = true;
         try { return previousRender.apply(this, args); }
         finally { timing.current.ended = performance.now(); }
      };
      gl.render = profiledRender;
      const resetTiming = () => { last = 0; started = 0; durations.length = 0; cpuDurations.length = 0; };
      document.addEventListener("visibilitychange", resetTiming);
      const before = addEffect(() => gl.info.reset());
      const after = addAfterEffect(() => {
         gpuTimer.end();
         const now = performance.now();
         if (document.hidden) { resetTiming(); return; }
         if (!timing.current.rendered) return;
         cpuDurations.push(Math.max(0, timing.current.ended - timing.current.started));
         if (last) {
            const elapsed = now - last;
            durations.push(elapsed);
            if (elapsed > 50) stalls++;
         }
         last = now;
         if (!started) started = now;
         if (now - started < 500 || !durations.length) return;
         // Driver queries belong to the telemetry cadence, not the render loop.
         const gpuMs = gpuTimer.poll();
         const sorted = [...durations].sort((a, b) => a - b);
         let sceneTriangles = 0;
         const buffers = new Set<ArrayBufferLike>();
         scene.traverse(object => {
            if (!(object instanceof Mesh)) return;
            const geometry = object.geometry;
            const attributes = [...Object.values(geometry.attributes), ...Object.values(geometry.morphAttributes).flat(), geometry.index];
            if (object instanceof InstancedMesh) attributes.push(object.instanceMatrix, object.instanceColor);
            for (const attribute of attributes) {
               if (!attribute) continue;
               const array = "data" in attribute ? attribute.data.array : attribute.array;
               if (array?.buffer) buffers.add(array.buffer);
            }
         });
         const sceneBuffersMiB = [...buffers].reduce((bytes, buffer) => bytes + buffer.byteLength, 0) / 1024 ** 2;
         scene.traverseVisible(object => {
            if (!(object instanceof Mesh)) return;
            const geometry = object.geometry;
            const vertices = geometry.index?.count ?? geometry.getAttribute("position")?.count ?? 0;
            const count = Math.max(0, Math.min(vertices - geometry.drawRange.start, geometry.drawRange.count));
            sceneTriangles += Math.floor(count / 3) * (object instanceof InstancedMesh ? object.count : 1);
         });
         sample.current({
            fps: 1000 * durations.length / durations.reduce((sum, ms) => sum + ms, 0),
            p95: sorted[Math.ceil(sorted.length * 0.95) - 1], stalls,
            sceneTriangles, triangles: gl.info.render.triangles, calls: gl.info.render.calls,
            textures: gl.info.memory.textures, geometries: gl.info.memory.geometries, dpr: gl.getPixelRatio(),
            cpuMs: cpuDurations.length ? cpuDurations.reduce((sum, ms) => sum + ms, 0) / cpuDurations.length : null,
            gpuMs, gpuTimingSupported: gpuTimer.supported, sceneBuffersMiB,
            heapMiB: (() => {
               const bytes = (performance as Performance & { memory?: { usedJSHeapSize?: number } }).memory?.usedJSHeapSize;
               return typeof bytes === "number" && Number.isFinite(bytes) && bytes >= 0 ? bytes / 1024 ** 2 : null;
            })(),
            heapLimitMiB: (() => {
               const bytes = (performance as Performance & { memory?: { jsHeapSizeLimit?: number } }).memory?.jsHeapSizeLimit;
               return typeof bytes === "number" && Number.isFinite(bytes) && bytes > 0 ? bytes / 1024 ** 2 : null;
            })(),
         });
         durations.length = 0; cpuDurations.length = 0; started = now;
      });
      return () => {
         before(); after();
         if (gl.render === profiledRender) gl.render = previousRender;
         gpuTimer.dispose();
         document.removeEventListener("visibilitychange", resetTiming);
         gl.info.autoReset = previousAutoReset; gl.info.reset();
      };
   }, [gl, scene]);
   return null;
}
